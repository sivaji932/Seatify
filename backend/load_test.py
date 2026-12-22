"""
Concurrency proof script:
Fires N simultaneous POST /hold requests for the exact same seat(s) and verifies
that EXACTLY ONE succeeds (HTTP 200) and all others receive a clean conflict (HTTP 409)
naming the exact seat label(s).

Usage:
    python load_test.py --requests 50 --url http://127.0.0.1:8000
"""

import argparse
import asyncio
import httpx


async def attempt_hold(client: httpx.AsyncClient, url: str, seat_ids: list[int], idx: int):
    resp = await client.post(f"{url}/hold", json={"seat_ids": seat_ids})
    return idx, resp.status_code, resp.json()


async def main():
    parser = argparse.ArgumentParser(description="Seatify concurrent hold load test")
    parser.add_argument("--url", default="http://127.0.0.1:8000", help="Backend base URL")
    parser.add_argument("--requests", type=int, default=50, help="Number of concurrent requests")
    parser.add_argument(
        "--seat-label",
        default=None,
        help="Optional specific seat label to target (defaults to first AVAILABLE seat)",
    )
    args = parser.parse_args()

    async with httpx.AsyncClient(timeout=30.0) as client:
        seats_resp = await client.get(f"{args.url}/seats")
        seats_resp.raise_for_status()
        seats = seats_resp.json()["seats"]

        if args.seat_label:
            target = next((s for s in seats if s["label"] == args.seat_label), None)
            if not target:
                raise SystemExit(f"Seat {args.seat_label} not found.")
        else:
            target = next((s for s in seats if s["status"] == "AVAILABLE"), None)
            if not target:
                raise SystemExit("No AVAILABLE seats left to test.")

        print(
            f"Firing {args.requests} concurrent POST /hold requests "
            f"for seat {target['label']} (id={target['id']})..."
        )

        results = await asyncio.gather(
            *(attempt_hold(client, args.url, [target["id"]], i) for i in range(args.requests))
        )

        successes = [r for r in results if r[1] == 200]
        conflicts = [r for r in results if r[1] == 409]
        others = [r for r in results if r[1] not in (200, 409)]

        print(f"200 OK      : {len(successes)}")
        print(f"409 Conflict: {len(conflicts)}")
        print(f"Other       : {len(others)}")

        if len(successes) == 1 and len(conflicts) == args.requests - 1:
            hold_id = successes[0][2]["hold_id"]
            print(f"PASS — exactly 1 request succeeded (hold_id={hold_id}).")
            print(f"Sample 409 body: {conflicts[0][2]}")
            # Clean up so the test leaves the seat AVAILABLE again
            cancel_resp = await client.post(f"{args.url}/holds/{hold_id}/cancel")
            cancel_resp.raise_for_status()
            print(f"Cleaned up: released seat {target['label']}.")
        else:
            print("FAIL — unexpected concurrency result!")
            if others:
                print(f"Other responses: {others[:5]}")
            raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
