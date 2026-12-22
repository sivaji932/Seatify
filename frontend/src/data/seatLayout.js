export const SHOW_INFO = {
  movie: 'Movie 1',
  theater: 'Theater A',
  totalSeats: 96,
};

/**
 * Seat sections ordered top-to-bottom (furthest from screen → closest to screen):
 *   - Upper Class (C):       12 seats — 2 rows × 6  (3 | aisle | 3)
 *   - Middle Class (B):      36 seats — 3 rows × 12 (6 | aisle | 6)
 *   - Front Class (A):       48 seats — 4 rows × 12 (6 | aisle | 6)
 */
export const SEAT_SECTIONS = [
  {
    key: 'C',
    title: 'Upper Class',
    rows: [
      { left: ['C1', 'C2', 'C3'], right: ['C4', 'C5', 'C6'] },
      { left: ['C7', 'C8', 'C9'], right: ['C10', 'C11', 'C12'] },
    ],
  },
  {
    key: 'B',
    title: 'Middle Class',
    rows: [
      {
        left: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'],
        right: ['B7', 'B8', 'B9', 'B10', 'B11', 'B12'],
      },
      {
        left: ['B13', 'B14', 'B15', 'B16', 'B17', 'B18'],
        right: ['B19', 'B20', 'B21', 'B22', 'B23', 'B24'],
      },
      {
        left: ['B25', 'B26', 'B27', 'B28', 'B29', 'B30'],
        right: ['B31', 'B32', 'B33', 'B34', 'B35', 'B36'],
      },
    ],
  },
  {
    key: 'A',
    title: 'Front Class',
    rows: [
      {
        left: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'],
        right: ['A7', 'A8', 'A9', 'A10', 'A11', 'A12'],
      },
      {
        left: ['A13', 'A14', 'A15', 'A16', 'A17', 'A18'],
        right: ['A19', 'A20', 'A21', 'A22', 'A23', 'A24'],
      },
      {
        left: ['A25', 'A26', 'A27', 'A28', 'A29', 'A30'],
        right: ['A31', 'A32', 'A33', 'A34', 'A35', 'A36'],
      },
      {
        left: ['A37', 'A38', 'A39', 'A40', 'A41', 'A42'],
        right: ['A43', 'A44', 'A45', 'A46', 'A47', 'A48'],
      },
    ],
  },
];
