// What the Hairology seed creates. It ends up on the shop's public booking
// page, so the seed refuses to run until CONFIRMED is true. Prices and hours
// come from hairology.gr (December 2026), minutes from the owner's family.
// Still to confirm: the hours, any break, the team, and the clean-up's price.
export const HAIROLOGY_DATA_CONFIRMED = false;

export const HAIROLOGY = {
  slug: 'hairology',
  shopName: 'Hairology',
  timezone: 'Europe/Athens',

  // Extra bookable team members besides the owner (who is always added).
  // They have no login; the owner can invite them from the Team page.
  staff: [] as { name: string }[],

  // price is in cents; duration in minutes, 0 for an extra done alongside
  // another service.
  services: [
    { name: 'Κούρεμα Ανδρικό', duration: 30, price: 1800 },
    { name: 'Κούρεμα Skin Fade', duration: 30, price: 1900 },
    { name: 'Κούρεμα όλο μηχανή (2 σκάλες)', duration: 30, price: 1500 },
    { name: 'Κούρεμα Εφηβικό', duration: 30, price: 1600 },
    { name: 'Κούρεμα παιδικό (έως 11 ετών)', duration: 30, price: 1500 },
    { name: 'Κούρεμα Ανδρικό και Τριμάρισμα', duration: 30, price: 2200 },
    { name: 'Κούρεμα μηχανή και Τριμάρισμα', duration: 30, price: 2000 },
    { name: 'Σχήμα Γενειάδας', duration: 15, price: 1000 },
    { name: 'Τριμάρισμα απλό', duration: 15, price: 800 },
    { name: 'Παραδοσιακό Ξύρισμα', duration: 30, price: 2000 },
    { name: 'Καθάρισμα Πλαϊνά', duration: 30, price: 800 },
    { name: 'Μάσκα & Peeling', duration: 0, price: 1300 },
    { name: 'Αποτρίχωση Προσώπου', duration: 0, price: 800 },
    { name: 'Αποτρίχωση με κερί (από 3€)', duration: 0, price: 300 },
  ] as {
    name: string;
    duration: number;
    price: number;
  }[],

  // Weekly opening hours, 24h "HH:mm". A day missing or `null` = closed.
  hours: {
    MON: [{ startTime: '09:00', endTime: '17:00' }],
    TUE: [{ startTime: '09:00', endTime: '20:30' }],
    WED: [{ startTime: '09:00', endTime: '17:00' }],
    THU: [{ startTime: '09:00', endTime: '20:30' }],
    FRI: [{ startTime: '09:00', endTime: '20:30' }],
    SAT: [{ startTime: '09:00', endTime: '17:00' }],
    SUN: null,
  } as Record<
    'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN',
    { startTime: string; endTime: string }[] | null
  >,
};
