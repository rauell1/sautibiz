/** The goods in a practice shop. They are also what the home page trial sells. */
type Sample = [en: string, sw: string, unit: string, price: number, cost: number, stock: number, low: number, aliases: string[]];

export const GOODS: Sample[] = [
  ["Sugar", "Sukari", "packet", 160, 135, 20, 6, ["sukari", "sugar"]],
  ["Cooking oil", "Mafuta ya kupikia", "litre", 320, 270, 18, 5, ["mafuta", "oil", "cooking oil"]],
  ["Maize flour", "Unga wa mahindi", "packet", 190, 165, 14, 6, ["unga", "flour", "maize flour", "unga wa ugali"]],
  ["Bread", "Mkate", "loaf", 70, 58, 12, 5, ["mkate", "mikate", "bread"]],
  ["Milk", "Maziwa", "packet", 60, 50, 7, 8, ["maziwa", "milk"]],
  ["Eggs", "Mayai", "piece", 18, 13, 60, 30, ["mayai", "yai", "eggs"]],
  ["Rice", "Mchele", "kilogram", 180, 145, 25, 8, ["mchele", "rice"]],
  ["Soap", "Sabuni", "bar", 55, 40, 3, 5, ["sabuni", "soap"]],
];
