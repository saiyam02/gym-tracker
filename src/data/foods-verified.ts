import type { FoodItem } from '../types';

/**
 * Curated, lab-verified nutrition database (USDA Foundation/SR Legacy & UK CoFID McCance & Widdowson).
 * Values are per 100g edible portion. Raw vs. cooked weights are explicitly separated and linked
 * via `counterpart_id` so users never accidentally log raw macros for cooked weight (or vice versa).
 */
export const VERIFIED_FOODS: FoodItem[] = [
  // ======================== MEAT, POULTRY & FISH ========================
  {
    id: 'vf-chicken-breast-raw', name: 'Chicken Breast (Skinless)', category: 'Protein', state: 'raw', counterpart_id: 'vf-chicken-breast-cooked',
    kcal_100g: 120, protein_100g: 22.5, carbs_100g: 0, fat_100g: 2.6, fiber_100g: 0,
    portions: [{ label: '1 medium fillet', grams: 165 }, { label: '1 large fillet', grams: 220 }], source: 'verified',
  },
  {
    id: 'vf-chicken-breast-cooked', name: 'Chicken Breast (Grilled / Roasted)', category: 'Protein', state: 'cooked', counterpart_id: 'vf-chicken-breast-raw',
    kcal_100g: 165, protein_100g: 31.0, carbs_100g: 0, fat_100g: 3.6, fiber_100g: 0,
    portions: [{ label: '1 cooked fillet', grams: 125 }, { label: '1 palm-sized piece', grams: 100 }], source: 'verified',
  },
  {
    id: 'vf-chicken-thigh-raw', name: 'Chicken Thigh (Boneless, Skinless)', category: 'Protein', state: 'raw', counterpart_id: 'vf-chicken-thigh-cooked',
    kcal_100g: 121, protein_100g: 19.7, carbs_100g: 0, fat_100g: 4.1, fiber_100g: 0,
    portions: [{ label: '1 thigh fillet', grams: 95 }], source: 'verified',
  },
  {
    id: 'vf-chicken-thigh-cooked', name: 'Chicken Thigh (Skinless, Cooked)', category: 'Protein', state: 'cooked', counterpart_id: 'vf-chicken-thigh-raw',
    kcal_100g: 179, protein_100g: 26.0, carbs_100g: 0, fat_100g: 8.2, fiber_100g: 0,
    portions: [{ label: '1 cooked thigh', grams: 72 }], source: 'verified',
  },
  {
    id: 'vf-turkey-mince-2', name: 'Turkey Breast Mince (2% Fat)', category: 'Protein', state: 'raw',
    kcal_100g: 109, protein_100g: 23.5, carbs_100g: 0, fat_100g: 1.8, fiber_100g: 0,
    portions: [{ label: 'Half UK pack', grams: 250 }], source: 'verified',
  },
  {
    id: 'vf-beef-mince-5-raw', name: 'Lean Beef Steak Mince (5% Fat)', category: 'Protein', state: 'raw', counterpart_id: 'vf-beef-mince-5-cooked',
    kcal_100g: 137, protein_100g: 21.4, carbs_100g: 0, fat_100g: 5.0, fiber_100g: 0,
    portions: [{ label: 'Half 500g pack', grams: 250 }, { label: 'Quarter pack', grams: 125 }], source: 'verified',
  },
  {
    id: 'vf-beef-mince-5-cooked', name: 'Lean Beef Mince (5% Fat, Pan-Browned)', category: 'Protein', state: 'cooked', counterpart_id: 'vf-beef-mince-5-raw',
    kcal_100g: 174, protein_100g: 27.6, carbs_100g: 0, fat_100g: 6.4, fiber_100g: 0,
    portions: [{ label: '1 serving', grams: 150 }], source: 'verified',
  },
  {
    id: 'vf-beef-mince-12', name: 'Beef Mince (12% Fat)', category: 'Protein', state: 'raw',
    kcal_100g: 189, protein_100g: 19.8, carbs_100g: 0, fat_100g: 12.0, fiber_100g: 0,
    portions: [{ label: 'Quarter 500g pack', grams: 125 }], source: 'verified',
  },
  {
    id: 'vf-sirloin-raw', name: 'Beef Sirloin Steak (Trimmed)', category: 'Protein', state: 'raw', counterpart_id: 'vf-sirloin-cooked',
    kcal_100g: 158, protein_100g: 22.0, carbs_100g: 0, fat_100g: 7.5, fiber_100g: 0,
    portions: [{ label: '1 steak (8 oz)', grams: 225 }], source: 'verified',
  },
  {
    id: 'vf-sirloin-cooked', name: 'Beef Sirloin Steak (Grilled)', category: 'Protein', state: 'cooked', counterpart_id: 'vf-sirloin-raw',
    kcal_100g: 206, protein_100g: 28.5, carbs_100g: 0, fat_100g: 9.8, fiber_100g: 0,
    portions: [{ label: '1 cooked steak', grams: 175 }], source: 'verified',
  },
  {
    id: 'vf-salmon-raw', name: 'Salmon Fillet (Atlantic)', category: 'Protein', state: 'raw', counterpart_id: 'vf-salmon-cooked',
    kcal_100g: 208, protein_100g: 20.4, carbs_100g: 0, fat_100g: 13.4, fiber_100g: 0,
    portions: [{ label: '1 UK fillet', grams: 120 }], source: 'verified',
  },
  {
    id: 'vf-salmon-cooked', name: 'Salmon Fillet (Baked / Grilled)', category: 'Protein', state: 'cooked', counterpart_id: 'vf-salmon-raw',
    kcal_100g: 232, protein_100g: 24.6, carbs_100g: 0, fat_100g: 14.6, fiber_100g: 0,
    portions: [{ label: '1 cooked fillet', grams: 100 }], source: 'verified',
  },
  {
    id: 'vf-cod-raw', name: 'Cod / White Fish Fillet', category: 'Protein', state: 'raw', counterpart_id: 'vf-cod-cooked',
    kcal_100g: 82, protein_100g: 17.8, carbs_100g: 0, fat_100g: 0.7, fiber_100g: 0,
    portions: [{ label: '1 fillet', grams: 140 }], source: 'verified',
  },
  {
    id: 'vf-cod-cooked', name: 'Cod / White Fish (Baked)', category: 'Protein', state: 'cooked', counterpart_id: 'vf-cod-raw',
    kcal_100g: 105, protein_100g: 22.8, carbs_100g: 0, fat_100g: 0.9, fiber_100g: 0,
    portions: [{ label: '1 cooked fillet', grams: 115 }], source: 'verified',
  },
  {
    id: 'vf-tuna-canned', name: 'Tuna Chunks in Spring Water (Drained)', category: 'Protein', state: 'prepared',
    kcal_100g: 109, protein_100g: 24.9, carbs_100g: 0, fat_100g: 0.9, fiber_100g: 0,
    portions: [{ label: '1 drained UK tin', grams: 112 }], source: 'verified',
  },
  {
    id: 'vf-prawns-cooked', name: 'King Prawns (Peeled, Cooked)', category: 'Protein', state: 'cooked',
    kcal_100g: 99, protein_100g: 24.0, carbs_100g: 0.2, fat_100g: 0.3, fiber_100g: 0,
    portions: [{ label: '1 pack', grams: 150 }], source: 'verified',
  },
  {
    id: 'vf-egg-whole', name: 'Whole Egg (Hen, Boiled / Poached / Raw)', category: 'Protein', state: 'prepared',
    kcal_100g: 143, protein_100g: 12.6, carbs_100g: 0.7, fat_100g: 9.5, fiber_100g: 0,
    portions: [{ label: '1 medium UK egg', grams: 50 }, { label: '1 large UK egg', grams: 60 }, { label: '2 large eggs', grams: 120 }, { label: '3 large eggs', grams: 180 }], source: 'verified',
  },
  {
    id: 'vf-egg-white', name: 'Liquid Egg Whites / Egg White', category: 'Protein', state: 'raw',
    kcal_100g: 52, protein_100g: 10.9, carbs_100g: 0.7, fat_100g: 0.2, fiber_100g: 0,
    portions: [{ label: '1 egg white', grams: 33 }, { label: '100 ml', grams: 100 }], source: 'verified',
  },
  {
    id: 'vf-bacon-medallion', name: 'Unstreaky Bacon Medallions (Trimmed, Grilled)', category: 'Protein', state: 'cooked',
    kcal_100g: 168, protein_100g: 31.0, carbs_100g: 0.5, fat_100g: 4.5, fiber_100g: 0,
    portions: [{ label: '2 medallions', grams: 50 }], source: 'verified',
  },

  // ======================== PLANT PROTEINS, DAIRY & SUPPLEMENTS ========================
  {
    id: 'vf-whey-isolate', name: 'Whey Protein Isolate Powder', category: 'Supplements', state: 'prepared',
    kcal_100g: 370, protein_100g: 86.0, carbs_100g: 2.5, fat_100g: 1.2, fiber_100g: 0,
    portions: [{ label: '1 scoop', grams: 30 }, { label: '1.5 scoops', grams: 45 }, { label: '2 scoops', grams: 60 }], source: 'verified',
  },
  {
    id: 'vf-whey-concentrate', name: 'Whey Protein Concentrate (Impact Whey)', category: 'Supplements', state: 'prepared',
    kcal_100g: 396, protein_100g: 78.0, carbs_100g: 6.0, fat_100g: 6.5, fiber_100g: 0,
    portions: [{ label: '1 scoop', grams: 30 }, { label: '2 scoops', grams: 60 }], source: 'verified',
  },
  {
    id: 'vf-clear-whey', name: 'Clear Whey Isolate', category: 'Supplements', state: 'prepared',
    kcal_100g: 344, protein_100g: 80.0, carbs_100g: 3.5, fat_100g: 0.5, fiber_100g: 0,
    portions: [{ label: '1 scoop', grams: 25 }], source: 'verified',
  },
  {
    id: 'vf-plant-protein', name: 'Vegan Pea / Soy Protein Blend', category: 'Supplements', state: 'prepared',
    kcal_100g: 380, protein_100g: 75.0, carbs_100g: 7.0, fat_100g: 5.5, fiber_100g: 4.0,
    portions: [{ label: '1 scoop', grams: 30 }], source: 'verified',
  },
  {
    id: 'vf-greek-yogurt-0', name: 'Greek Yogurt 0% Fat (Fage Total 0%)', category: 'Dairy', state: 'prepared',
    kcal_100g: 54, protein_100g: 10.3, carbs_100g: 3.0, fat_100g: 0, fiber_100g: 0,
    portions: [{ label: '1 small pot', grams: 150 }, { label: '1 bowl', grams: 200 }, { label: '250g serving', grams: 250 }], source: 'verified',
  },
  {
    id: 'vf-greek-yogurt-5', name: 'Greek Yogurt 5% Fat', category: 'Dairy', state: 'prepared',
    kcal_100g: 93, protein_100g: 9.0, carbs_100g: 3.0, fat_100g: 5.0, fiber_100g: 0,
    portions: [{ label: '1 serving', grams: 150 }], source: 'verified',
  },
  {
    id: 'vf-skyr', name: 'Skyr Icelandic Yogurt (0% Fat)', category: 'Dairy', state: 'prepared',
    kcal_100g: 63, protein_100g: 11.0, carbs_100g: 4.0, fat_100g: 0.2, fiber_100g: 0,
    portions: [{ label: '1 pot', grams: 150 }, { label: '200g bowl', grams: 200 }], source: 'verified',
  },
  {
    id: 'vf-cottage-cheese', name: 'Cottage Cheese (Natural)', category: 'Dairy', state: 'prepared',
    kcal_100g: 98, protein_100g: 11.1, carbs_100g: 3.4, fat_100g: 4.3, fiber_100g: 0,
    portions: [{ label: 'Half 300g tub', grams: 150 }], source: 'verified',
  },
  {
    id: 'vf-cottage-cheese-low', name: 'Low-Fat Cottage Cheese (1.5%)', category: 'Dairy', state: 'prepared',
    kcal_100g: 72, protein_100g: 12.0, carbs_100g: 3.1, fat_100g: 1.5, fiber_100g: 0,
    portions: [{ label: 'Half 300g tub', grams: 150 }], source: 'verified',
  },
  {
    id: 'vf-milk-semi', name: 'Semi-Skimmed Milk (UK Green Top, 1.7%)', category: 'Dairy', state: 'prepared',
    kcal_100g: 47, protein_100g: 3.5, carbs_100g: 4.7, fat_100g: 1.7, fiber_100g: 0,
    portions: [{ label: 'Splash in tea/coffee', grams: 40 }, { label: '200 ml glass', grams: 206 }, { label: '300 ml shake', grams: 309 }], source: 'verified',
  },
  {
    id: 'vf-milk-whole', name: 'Whole Milk (UK Blue Top, 3.6%)', category: 'Dairy', state: 'prepared',
    kcal_100g: 64, protein_100g: 3.4, carbs_100g: 4.6, fat_100g: 3.6, fiber_100g: 0,
    portions: [{ label: 'Splash', grams: 40 }, { label: '200 ml glass', grams: 206 }], source: 'verified',
  },
  {
    id: 'vf-milk-skim', name: 'Skimmed Milk (UK Red Top, 0.1%)', category: 'Dairy', state: 'prepared',
    kcal_100g: 35, protein_100g: 3.5, carbs_100g: 4.9, fat_100g: 0.2, fiber_100g: 0,
    portions: [{ label: '250 ml', grams: 258 }], source: 'verified',
  },
  {
    id: 'vf-oat-milk', name: 'Oat Milk (Barista / Unsweetened)', category: 'Dairy', state: 'prepared',
    kcal_100g: 59, protein_100g: 1.0, carbs_100g: 6.6, fat_100g: 3.0, fiber_100g: 0.8,
    portions: [{ label: 'Latte / Flat white milk', grams: 200 }], source: 'verified',
  },
  {
    id: 'vf-cheddar', name: 'Mature Cheddar Cheese', category: 'Dairy', state: 'prepared',
    kcal_100g: 416, protein_100g: 25.4, carbs_100g: 0.1, fat_100g: 34.9, fiber_100g: 0,
    portions: [{ label: 'Matchbox / grated serving', grams: 30 }], source: 'verified',
  },
  {
    id: 'vf-paneer', name: 'Paneer (Full-Fat Indian Cottage Cheese)', category: 'South Asian', state: 'raw',
    kcal_100g: 296, protein_100g: 20.5, carbs_100g: 2.2, fat_100g: 22.8, fiber_100g: 0,
    portions: [{ label: 'Half 225g UK block', grams: 112 }, { label: '100g cubes', grams: 100 }], source: 'verified',
  },
  {
    id: 'vf-tofu-firm', name: 'Firm Tofu (Drained)', category: 'Protein', state: 'raw',
    kcal_100g: 144, protein_100g: 15.8, carbs_100g: 1.9, fat_100g: 8.7, fiber_100g: 1.2,
    portions: [{ label: 'Half UK block', grams: 140 }], source: 'verified',
  },
  {
    id: 'vf-soya-chunks-raw', name: 'Soya Chunks / TVP (Dry Weight)', category: 'South Asian', state: 'raw', counterpart_id: 'vf-soya-chunks-cooked',
    kcal_100g: 345, protein_100g: 52.0, carbs_100g: 33.0, fat_100g: 0.5, fiber_100g: 13.0,
    portions: [{ label: '1 dry cup / bowl', grams: 50 }], source: 'verified',
  },
  {
    id: 'vf-soya-chunks-cooked', name: 'Soya Chunks (Boiled & Squeezed)', category: 'South Asian', state: 'cooked', counterpart_id: 'vf-soya-chunks-raw',
    kcal_100g: 115, protein_100g: 17.3, carbs_100g: 11.0, fat_100g: 0.2, fiber_100g: 4.3,
    portions: [{ label: '1 cooked bowl', grams: 150 }], source: 'verified',
  },

  // ======================== GRAINS, RICE, PASTA, BREAD & POTATOES ========================
  {
    id: 'vf-basmati-raw', name: 'White Basmati Rice (Uncooked / Dry)', category: 'Carbs', state: 'raw', counterpart_id: 'vf-basmati-cooked',
    kcal_100g: 354, protein_100g: 8.2, carbs_100g: 77.8, fat_100g: 0.8, fiber_100g: 1.4,
    portions: [{ label: '1 standard dry portion', grams: 75 }, { label: 'Large dry portion', grams: 100 }], source: 'verified',
  },
  {
    id: 'vf-basmati-cooked', name: 'White Basmati Rice (Boiled / Steamed)', category: 'Carbs', state: 'cooked', counterpart_id: 'vf-basmati-raw',
    kcal_100g: 125, protein_100g: 2.9, carbs_100g: 27.5, fat_100g: 0.3, fiber_100g: 0.5,
    portions: [{ label: '1 medium bowl', grams: 180 }, { label: '1 microwave pouch', grams: 250 }, { label: 'Half pouch', grams: 125 }], source: 'verified',
  },
  {
    id: 'vf-brown-rice-raw', name: 'Wholegrain Brown Rice (Dry)', category: 'Carbs', state: 'raw', counterpart_id: 'vf-brown-rice-cooked',
    kcal_100g: 362, protein_100g: 7.5, carbs_100g: 76.0, fat_100g: 2.7, fiber_100g: 3.4,
    portions: [{ label: '1 dry portion', grams: 75 }], source: 'verified',
  },
  {
    id: 'vf-brown-rice-cooked', name: 'Wholegrain Brown Rice (Boiled)', category: 'Carbs', state: 'cooked', counterpart_id: 'vf-brown-rice-raw',
    kcal_100g: 123, protein_100g: 2.7, carbs_100g: 25.6, fat_100g: 1.0, fiber_100g: 1.6,
    portions: [{ label: '1 bowl', grams: 180 }], source: 'verified',
  },
  {
    id: 'vf-oats-dry', name: 'Rolled Porridge Oats (Dry)', category: 'Carbs', state: 'raw',
    kcal_100g: 375, protein_100g: 11.2, carbs_100g: 60.0, fat_100g: 8.0, fiber_100g: 9.0,
    portions: [{ label: 'Small bowl (40g)', grams: 40 }, { label: 'Medium bowl (50g)', grams: 50 }, { label: 'Large gym bowl (80g)', grams: 80 }], source: 'verified',
  },
  {
    id: 'vf-pasta-raw', name: 'White Durum Wheat Pasta (Dry)', category: 'Carbs', state: 'raw', counterpart_id: 'vf-pasta-cooked',
    kcal_100g: 356, protein_100g: 12.5, carbs_100g: 72.0, fat_100g: 1.5, fiber_100g: 3.0,
    portions: [{ label: '1 dry portion', grams: 75 }, { label: 'Large dry portion', grams: 100 }], source: 'verified',
  },
  {
    id: 'vf-pasta-cooked', name: 'White Pasta (Boiled, Drained)', category: 'Carbs', state: 'cooked', counterpart_id: 'vf-pasta-raw',
    kcal_100g: 158, protein_100g: 5.8, carbs_100g: 30.9, fat_100g: 0.9, fiber_100g: 1.8,
    portions: [{ label: '1 cooked bowl', grams: 200 }], source: 'verified',
  },
  {
    id: 'vf-quinoa-cooked', name: 'Quinoa (Cooked)', category: 'Carbs', state: 'cooked',
    kcal_100g: 120, protein_100g: 4.4, carbs_100g: 21.3, fat_100g: 1.9, fiber_100g: 2.8,
    portions: [{ label: '1 bowl', grams: 185 }], source: 'verified',
  },
  {
    id: 'vf-potato-raw', name: 'White Potato (Raw Weight)', category: 'Carbs', state: 'raw', counterpart_id: 'vf-potato-baked',
    kcal_100g: 77, protein_100g: 2.0, carbs_100g: 17.5, fat_100g: 0.1, fiber_100g: 2.2,
    portions: [{ label: 'Medium potato', grams: 180 }, { label: 'Large jacket potato', grams: 280 }], source: 'verified',
  },
  {
    id: 'vf-potato-baked', name: 'Jacket / Baked White Potato (Flesh & Skin, No Butter)', category: 'Carbs', state: 'cooked', counterpart_id: 'vf-potato-raw',
    kcal_100g: 93, protein_100g: 2.5, carbs_100g: 21.2, fat_100g: 0.1, fiber_100g: 2.2,
    portions: [{ label: '1 cooked jacket potato', grams: 220 }], source: 'verified',
  },
  {
    id: 'vf-sweet-potato-raw', name: 'Sweet Potato (Raw Weight)', category: 'Carbs', state: 'raw', counterpart_id: 'vf-sweet-potato-baked',
    kcal_100g: 86, protein_100g: 1.6, carbs_100g: 20.1, fat_100g: 0.1, fiber_100g: 3.0,
    portions: [{ label: '1 medium sweet potato', grams: 180 }], source: 'verified',
  },
  {
    id: 'vf-sweet-potato-baked', name: 'Sweet Potato (Baked in Skin)', category: 'Carbs', state: 'cooked', counterpart_id: 'vf-sweet-potato-raw',
    kcal_100g: 90, protein_100g: 2.0, carbs_100g: 20.7, fat_100g: 0.2, fiber_100g: 3.3,
    portions: [{ label: '1 baked sweet potato', grams: 150 }], source: 'verified',
  },
  {
    id: 'vf-bread-wholemeal', name: 'Wholemeal Bread (Medium Sliced, UK)', category: 'Carbs', state: 'prepared',
    kcal_100g: 247, protein_100g: 11.2, carbs_100g: 41.3, fat_100g: 2.5, fiber_100g: 7.0,
    portions: [{ label: '1 slice', grams: 40 }, { label: '2 slices', grams: 80 }], source: 'verified',
  },
  {
    id: 'vf-bread-sourdough', name: 'Sourdough Bread', category: 'Carbs', state: 'prepared',
    kcal_100g: 259, protein_100g: 9.4, carbs_100g: 50.0, fat_100g: 1.7, fiber_100g: 2.9,
    portions: [{ label: '1 slice', grams: 50 }, { label: '2 slices', grams: 100 }], source: 'verified',
  },
  {
    id: 'vf-bagel', name: 'Plain Bagel (New York Bakery style)', category: 'Carbs', state: 'prepared',
    kcal_100g: 266, protein_100g: 9.9, carbs_100g: 51.8, fat_100g: 1.6, fiber_100g: 3.2,
    portions: [{ label: '1 bagel', grams: 85 }], source: 'verified',
  },
  {
    id: 'vf-tortilla-wrap', name: 'Large Flour Tortilla Wrap', category: 'Carbs', state: 'prepared',
    kcal_100g: 304, protein_100g: 8.2, carbs_100g: 51.5, fat_100g: 6.4, fiber_100g: 3.1,
    portions: [{ label: '1 large wrap', grams: 62 }], source: 'verified',
  },

  // ======================== SOUTH ASIAN / INDIAN STAPLES ========================
  {
    id: 'vf-roti-dry', name: 'Wholewheat Roti / Chapati (Phulka, No Ghee)', category: 'South Asian', state: 'cooked',
    kcal_100g: 297, protein_100g: 9.8, carbs_100g: 58.0, fat_100g: 2.1, fiber_100g: 8.5,
    portions: [{ label: '1 home roti (35g)', grams: 35 }, { label: '2 rotis (70g)', grams: 70 }, { label: '3 rotis (105g)', grams: 105 }], source: 'verified',
  },
  {
    id: 'vf-roti-ghee', name: 'Wholewheat Roti / Chapati (Brushed with 1/2 tsp Ghee)', category: 'South Asian', state: 'cooked',
    kcal_100g: 342, protein_100g: 9.1, carbs_100g: 54.0, fat_100g: 8.8, fiber_100g: 7.9,
    portions: [{ label: '1 ghee roti (38g)', grams: 38 }, { label: '2 ghee rotis (76g)', grams: 76 }], source: 'verified',
  },
  {
    id: 'vf-paratha-plain', name: 'Plain Wholewheat Paratha (Home-Cooked)', category: 'South Asian', state: 'cooked',
    kcal_100g: 326, protein_100g: 7.5, carbs_100g: 49.0, fat_100g: 10.5, fiber_100g: 6.2,
    portions: [{ label: '1 medium paratha', grams: 65 }], source: 'verified',
  },
  {
    id: 'vf-naan-plain', name: 'Plain Tandoori Naan', category: 'South Asian', state: 'cooked',
    kcal_100g: 291, protein_100g: 8.7, carbs_100g: 50.4, fat_100g: 5.7, fiber_100g: 2.2,
    portions: [{ label: '1 restaurant naan', grams: 130 }, { label: 'Half naan', grams: 65 }], source: 'verified',
  },
  {
    id: 'vf-naan-garlic', name: 'Garlic & Butter Naan', category: 'South Asian', state: 'cooked',
    kcal_100g: 332, protein_100g: 8.3, carbs_100g: 48.0, fat_100g: 11.4, fiber_100g: 2.2,
    portions: [{ label: '1 garlic naan', grams: 140 }], source: 'verified',
  },
  {
    id: 'vf-toor-dal-boiled', name: 'Yellow Toor / Moong Dal (Plain Boiled, No Tadka Oil)', category: 'South Asian', state: 'cooked',
    kcal_100g: 116, protein_100g: 7.2, carbs_100g: 20.1, fat_100g: 0.5, fiber_100g: 5.2,
    portions: [{ label: '1 katori / small bowl', grams: 150 }, { label: 'Large bowl', grams: 250 }], source: 'verified',
  },
  {
    id: 'vf-dal-tadka', name: 'Yellow Dal Tadka (Home-Style with Light Tempering)', category: 'South Asian', state: 'cooked',
    kcal_100g: 138, protein_100g: 6.8, carbs_100g: 18.5, fat_100g: 4.1, fiber_100g: 4.8,
    portions: [{ label: '1 katori (150g)', grams: 150 }, { label: '1 bowl (220g)', grams: 220 }], source: 'verified',
  },
  {
    id: 'vf-dal-makhani', name: 'Dal Makhani (Black Lentils with Cream & Butter)', category: 'South Asian', state: 'cooked',
    kcal_100g: 175, protein_100g: 6.5, carbs_100g: 17.5, fat_100g: 8.8, fiber_100g: 5.0,
    portions: [{ label: '1 katori (150g)', grams: 150 }, { label: 'Takeaway tub (300g)', grams: 300 }], source: 'verified',
  },
  {
    id: 'vf-chickpeas-cooked', name: 'Chickpeas / Chana (Boiled or Canned, Drained)', category: 'South Asian', state: 'cooked',
    kcal_100g: 164, protein_100g: 8.9, carbs_100g: 27.4, fat_100g: 2.6, fiber_100g: 7.6,
    portions: [{ label: 'Half drained UK tin', grams: 120 }, { label: 'Full drained tin', grams: 240 }], source: 'verified',
  },
  {
    id: 'vf-chana-masala', name: 'Chana Masala / Chole (Home-Style)', category: 'South Asian', state: 'cooked',
    kcal_100g: 152, protein_100g: 7.1, carbs_100g: 21.0, fat_100g: 4.6, fiber_100g: 6.0,
    portions: [{ label: '1 bowl', grams: 200 }], source: 'verified',
  },
  {
    id: 'vf-rajma-masala', name: 'Rajma (Red Kidney Bean Curry, Home-Style)', category: 'South Asian', state: 'cooked',
    kcal_100g: 140, protein_100g: 7.4, carbs_100g: 19.5, fat_100g: 3.6, fiber_100g: 5.8,
    portions: [{ label: '1 bowl', grams: 200 }], source: 'verified',
  },
  {
    id: 'vf-chicken-tikka-dry', name: 'Chicken Tikka (Tandoori Grilled Breast Chunks)', category: 'South Asian', state: 'cooked',
    kcal_100g: 168, protein_100g: 28.0, carbs_100g: 2.5, fat_100g: 5.0, fiber_100g: 0.3,
    portions: [{ label: 'Starter portion', grams: 150 }, { label: 'Main portion', grams: 240 }], source: 'verified',
  },
  {
    id: 'vf-paneer-tikka', name: 'Paneer Tikka (Grilled with Peppers & Onion)', category: 'South Asian', state: 'cooked',
    kcal_100g: 235, protein_100g: 15.5, carbs_100g: 5.5, fat_100g: 17.0, fiber_100g: 1.2,
    portions: [{ label: '1 skewer portion', grams: 160 }], source: 'verified',
  },
  {
    id: 'vf-palak-paneer', name: 'Palak / Saag Paneer (Home-Style)', category: 'South Asian', state: 'cooked',
    kcal_100g: 162, protein_100g: 9.2, carbs_100g: 5.8, fat_100g: 11.6, fiber_100g: 2.4,
    portions: [{ label: '1 bowl', grams: 200 }], source: 'verified',
  },
  {
    id: 'vf-chicken-curry-home', name: 'Home-Style Chicken Curry (Onion-Tomato Gravy)', category: 'South Asian', state: 'cooked',
    kcal_100g: 154, protein_100g: 16.5, carbs_100g: 4.5, fat_100g: 7.8, fiber_100g: 1.2,
    portions: [{ label: '1 bowl', grams: 220 }], source: 'verified',
  },
  {
    id: 'vf-butter-chicken', name: 'Butter Chicken / Chicken Tikka Masala (Restaurant)', category: 'South Asian', state: 'cooked',
    kcal_100g: 205, protein_100g: 14.0, carbs_100g: 7.5, fat_100g: 13.5, fiber_100g: 1.0,
    portions: [{ label: 'Half takeaway tub', grams: 200 }, { label: 'Full takeaway tub', grams: 380 }], source: 'verified',
  },
  {
    id: 'vf-chicken-biryani', name: 'Chicken Biryani', category: 'South Asian', state: 'cooked',
    kcal_100g: 172, protein_100g: 10.5, carbs_100g: 21.0, fat_100g: 5.2, fiber_100g: 1.2,
    portions: [{ label: '1 plate (300g)', grams: 300 }, { label: 'Large takeaway (450g)', grams: 450 }], source: 'verified',
  },
  {
    id: 'vf-idli', name: 'Steamed Rice Idli', category: 'South Asian', state: 'cooked',
    kcal_100g: 146, protein_100g: 4.4, carbs_100g: 30.2, fat_100g: 0.6, fiber_100g: 1.5,
    portions: [{ label: '1 idli', grams: 40 }, { label: '3 idlis', grams: 120 }], source: 'verified',
  },
  {
    id: 'vf-dosa-plain', name: 'Plain Crispy Dosa', category: 'South Asian', state: 'cooked',
    kcal_100g: 208, protein_100g: 4.8, carbs_100g: 34.0, fat_100g: 5.8, fiber_100g: 1.8,
    portions: [{ label: '1 dosa', grams: 95 }], source: 'verified',
  },
  {
    id: 'vf-raita', name: 'Cucumber Raita (with Low-Fat Yogurt)', category: 'South Asian', state: 'prepared',
    kcal_100g: 56, protein_100g: 4.2, carbs_100g: 4.5, fat_100g: 2.2, fiber_100g: 0.4,
    portions: [{ label: 'Small bowl', grams: 100 }], source: 'verified',
  },

  // ======================== FATS, OILS, NUTS & SPREADS ========================
  {
    id: 'vf-olive-oil', name: 'Extra Virgin Olive Oil / Cooking Oil', category: 'Fats & Oils', state: 'prepared',
    kcal_100g: 884, protein_100g: 0, carbs_100g: 0, fat_100g: 100, fiber_100g: 0,
    portions: [{ label: '1 tsp (4.5g)', grams: 4.5 }, { label: '1 tbsp (13.5g)', grams: 13.5 }, { label: '5 sprays (1g)', grams: 1 }], source: 'verified',
  },
  {
    id: 'vf-ghee', name: 'Pure Ghee (Clarified Butter)', category: 'Fats & Oils', state: 'prepared',
    kcal_100g: 897, protein_100g: 0.2, carbs_100g: 0, fat_100g: 99.5, fiber_100g: 0,
    portions: [{ label: '1 tsp (5g)', grams: 5 }, { label: '1 tbsp (14g)', grams: 14 }], source: 'verified',
  },
  {
    id: 'vf-butter', name: 'Salted Butter', category: 'Fats & Oils', state: 'prepared',
    kcal_100g: 717, protein_100g: 0.9, carbs_100g: 0.1, fat_100g: 81.1, fiber_100g: 0,
    portions: [{ label: 'Thin spread (7g)', grams: 7 }, { label: '1 pat / knob (10g)', grams: 10 }], source: 'verified',
  },
  {
    id: 'vf-peanut-butter', name: '100% Natural Peanut Butter', category: 'Fats & Oils', state: 'prepared',
    kcal_100g: 596, protein_100g: 27.5, carbs_100g: 12.0, fat_100g: 48.0, fiber_100g: 8.0,
    portions: [{ label: '1 level tbsp (16g)', grams: 16 }, { label: '1 heaped tbsp (25g)', grams: 25 }], source: 'verified',
  },
  {
    id: 'vf-almonds', name: 'Whole Raw / Roasted Almonds', category: 'Fats & Oils', state: 'prepared',
    kcal_100g: 579, protein_100g: 21.2, carbs_100g: 21.6, fat_100g: 49.9, fiber_100g: 12.5,
    portions: [{ label: '10 almonds (12g)', grams: 12 }, { label: 'Small handful (28g)', grams: 28 }], source: 'verified',
  },
  {
    id: 'vf-walnuts', name: 'Walnut Halves', category: 'Fats & Oils', state: 'prepared',
    kcal_100g: 654, protein_100g: 15.2, carbs_100g: 13.7, fat_100g: 65.2, fiber_100g: 6.7,
    portions: [{ label: 'Small handful (28g)', grams: 28 }], source: 'verified',
  },
  {
    id: 'vf-cashews', name: 'Cashew Nuts', category: 'Fats & Oils', state: 'prepared',
    kcal_100g: 553, protein_100g: 18.2, carbs_100g: 30.2, fat_100g: 43.9, fiber_100g: 3.3,
    portions: [{ label: 'Small handful (28g)', grams: 28 }], source: 'verified',
  },
  {
    id: 'vf-chia-seeds', name: 'Chia Seeds', category: 'Fats & Oils', state: 'raw',
    kcal_100g: 486, protein_100g: 16.5, carbs_100g: 42.1, fat_100g: 30.7, fiber_100g: 34.4,
    portions: [{ label: '1 tbsp (12g)', grams: 12 }], source: 'verified',
  },
  {
    id: 'vf-avocado', name: 'Avocado (Flesh Only)', category: 'Fats & Oils', state: 'raw',
    kcal_100g: 160, protein_100g: 2.0, carbs_100g: 8.5, fat_100g: 14.7, fiber_100g: 6.7,
    portions: [{ label: 'Half medium avocado', grams: 70 }, { label: 'Whole medium avocado', grams: 140 }], source: 'verified',
  },
  {
    id: 'vf-honey', name: 'Pure Honey', category: 'Carbs', state: 'prepared',
    kcal_100g: 304, protein_100g: 0.3, carbs_100g: 82.4, fat_100g: 0, fiber_100g: 0.2,
    portions: [{ label: '1 tsp (7g)', grams: 7 }, { label: '1 tbsp (21g)', grams: 21 }], source: 'verified',
  },

  // ======================== FRUITS & VEGETABLES ========================
  {
    id: 'vf-banana', name: 'Banana (Peeled Flesh)', category: 'Fruit & Veg', state: 'raw',
    kcal_100g: 89, protein_100g: 1.1, carbs_100g: 22.8, fat_100g: 0.3, fiber_100g: 2.6,
    portions: [{ label: 'Small banana', grams: 90 }, { label: 'Medium banana', grams: 118 }, { label: 'Large banana', grams: 140 }], source: 'verified',
  },
  {
    id: 'vf-apple', name: 'Apple (Fresh, Cored)', category: 'Fruit & Veg', state: 'raw',
    kcal_100g: 52, protein_100g: 0.3, carbs_100g: 13.8, fat_100g: 0.2, fiber_100g: 2.4,
    portions: [{ label: '1 medium apple', grams: 150 }], source: 'verified',
  },
  {
    id: 'vf-blueberries', name: 'Blueberries', category: 'Fruit & Veg', state: 'raw',
    kcal_100g: 57, protein_100g: 0.7, carbs_100g: 14.5, fat_100g: 0.3, fiber_100g: 2.4,
    portions: [{ label: 'Handful (80g)', grams: 80 }, { label: '150g punnet', grams: 150 }], source: 'verified',
  },
  {
    id: 'vf-strawberries', name: 'Strawberries', category: 'Fruit & Veg', state: 'raw',
    kcal_100g: 32, protein_100g: 0.7, carbs_100g: 7.7, fat_100g: 0.3, fiber_100g: 2.0,
    portions: [{ label: 'Cup / bowl (150g)', grams: 150 }], source: 'verified',
  },
  {
    id: 'vf-dates-medjool', name: 'Medjool Dates (Pitted)', category: 'Fruit & Veg', state: 'raw',
    kcal_100g: 277, protein_100g: 1.8, carbs_100g: 75.0, fat_100g: 0.2, fiber_100g: 6.7,
    portions: [{ label: '1 Medjool date (24g)', grams: 24 }, { label: '2 dates (48g)', grams: 48 }], source: 'verified',
  },
  {
    id: 'vf-broccoli', name: 'Broccoli Florets (Steamed / Boiled)', category: 'Fruit & Veg', state: 'cooked',
    kcal_100g: 35, protein_100g: 2.4, carbs_100g: 7.2, fat_100g: 0.4, fiber_100g: 3.3,
    portions: [{ label: 'Side portion', grams: 100 }], source: 'verified',
  },
  {
    id: 'vf-spinach', name: 'Baby Spinach (Raw or Wilted)', category: 'Fruit & Veg', state: 'raw',
    kcal_100g: 23, protein_100g: 2.9, carbs_100g: 3.6, fat_100g: 0.4, fiber_100g: 2.2,
    portions: [{ label: 'Big handful', grams: 50 }, { label: '100g bag', grams: 100 }], source: 'verified',
  },
  {
    id: 'vf-mixed-veg', name: 'Mixed Vegetables (Peas, Carrots, Sweetcorn, Boiled)', category: 'Fruit & Veg', state: 'cooked',
    kcal_100g: 65, protein_100g: 3.3, carbs_100g: 13.0, fat_100g: 0.5, fiber_100g: 4.0,
    portions: [{ label: '1 cup / side', grams: 120 }], source: 'verified',
  },
];

export const VERIFIED_MAP: Record<string, FoodItem> = Object.fromEntries(VERIFIED_FOODS.map((f) => [f.id, f]));
