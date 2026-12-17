// Static food and exercise catalogs for the demo.
//
// The server's default food seed is currently empty, so the demo ships its own
// curated list. Names deliberately include keywords NutritionPage's meal
// scoring looks for (dal, oats, salmon, spinach, ...). Exercise muscle groups
// use only values from the Exercise model enum.

import type { DemoExercise, DemoFood, ExerciseCategory, MuscleGroup, ServingUnit } from './types';

const slug = (name: string) =>
    name.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

type FoodRow = [name: string, kcal: number, protein: number, carbs: number, fat: number, unit?: ServingUnit, gramsPerServing?: number];

const FOOD_ROWS: FoodRow[] = [
    // Protein
    ['Chicken Breast (grilled)', 165, 31, 0, 3.6],
    ['Chicken Curry', 150, 14, 4, 9],
    ['Chicken Biryani', 180, 9, 24, 5.5],
    ['Grilled Salmon', 208, 20, 0, 13],
    ['Tuna (canned in water)', 116, 26, 0, 0.8],
    ['Lean Beef Mince', 176, 20, 0, 10],
    ['Boiled Egg', 155, 13, 1.1, 11, 'piece', 50],
    ['Paneer', 265, 18, 1.2, 21],
    ['Tofu', 76, 8, 1.9, 4.8],
    ['Soya Chunks (cooked)', 120, 13, 9, 0.5],
    ['Whey Protein', 400, 80, 8, 6, 'scoop', 30],
    ['Greek Yogurt (plain)', 97, 9, 3.6, 5],
    ['Cottage Cheese', 98, 11, 3.4, 4.3],
    ['Curd (Dahi)', 61, 3.5, 4.7, 3.3],
    ['Milk (toned)', 58, 3.1, 4.7, 3, 'ml', 1],
    ['Protein Bar', 380, 30, 40, 12, 'piece', 60],
    // Indian staples
    ['Dal Tadka', 116, 6.8, 15, 3.5],
    ['Rajma Curry', 140, 7, 18, 4.5],
    ['Chole (Chickpea Curry)', 164, 8.9, 27, 2.6],
    ['Lentil Soup', 90, 6, 13, 1.5],
    ['Sambar', 65, 3, 9, 2],
    ['Idli', 130, 4, 27, 0.4, 'piece', 40],
    ['Masala Dosa', 165, 4, 27, 5, 'piece', 120],
    ['Poha', 130, 2.6, 23, 3],
    ['Upma', 145, 3.5, 22, 5],
    ['Khichdi', 120, 4.5, 20, 2.5],
    ['Vegetable Pulao', 150, 3, 25, 4],
    ['Curd Rice', 130, 3, 20, 3.5],
    ['Whole Wheat Roti', 297, 9.6, 50, 7.5, 'piece', 40],
    ['Aloo Paratha', 260, 6, 38, 9, 'piece', 120],
    ['Masala Chai', 45, 1.5, 6, 1.5, 'cup', 150],
    ['Samosa', 262, 4.6, 30, 14, 'piece', 60],
    ['Gulab Jamun', 380, 5, 50, 17, 'piece', 40],
    // Grains & carbs
    ['Brown Rice (cooked)', 112, 2.6, 23, 0.9],
    ['White Rice (cooked)', 130, 2.7, 28, 0.3],
    ['Rolled Oats', 389, 16.9, 66, 6.9],
    ['Quinoa (cooked)', 120, 4.4, 21, 1.9],
    ['Sweet Potato (baked)', 90, 2, 21, 0.2],
    ['Whole Wheat Bread', 247, 13, 41, 3.4, 'slice', 32],
    ['Pasta (cooked)', 158, 5.8, 31, 0.9],
    ['Granola', 471, 10, 64, 20],
    // Vegetables
    ['Sauteed Spinach', 41, 3, 4, 1.5],
    ['Broccoli (steamed)', 35, 2.4, 7, 0.4],
    ['Mixed Vegetable Salad', 25, 1.4, 5, 0.2],
    ['Mushroom Stir Fry', 60, 3, 5, 3.5],
    ['Tomato Soup', 40, 1, 7, 1],
    // Fruit
    ['Banana', 89, 1.1, 23, 0.3, 'piece', 118],
    ['Apple', 52, 0.3, 14, 0.2, 'piece', 182],
    ['Orange', 47, 0.9, 12, 0.1, 'piece', 130],
    ['Mango', 60, 0.8, 15, 0.4],
    ['Blueberries', 57, 0.7, 14, 0.3],
    ['Strawberries', 32, 0.7, 7.7, 0.3],
    ['Avocado', 160, 2, 9, 15, 'piece', 136],
    // Fats, nuts & extras
    ['Almonds', 579, 21, 22, 50],
    ['Walnuts', 654, 15, 14, 65],
    ['Peanuts (roasted)', 567, 26, 16, 49],
    ['Peanut Butter', 588, 25, 20, 50, 'tbsp', 16],
    ['Chia Seeds', 486, 17, 42, 31, 'tbsp', 12],
    ['Olive Oil', 884, 0, 0, 100, 'tbsp', 14],
    ['Ghee', 900, 0, 0, 100, 'tbsp', 13],
    ['Hummus', 166, 7.9, 14, 9.6, 'tbsp', 15],
    ['Dark Chocolate (70%)', 598, 7.8, 46, 43],
    ['Honey', 304, 0.3, 82, 0, 'tbsp', 21],
    ['Cheese Slice', 300, 18, 5, 23, 'slice', 20],
    // Drinks
    ['Green Tea', 1, 0, 0.2, 0, 'cup', 240],
    ['Black Coffee', 2, 0.3, 0, 0, 'cup', 240],
    ['Orange Juice', 45, 0.7, 10, 0.2, 'ml', 1],
];

export const DEMO_FOODS: DemoFood[] = FOOD_ROWS.map(([name, kcal, protein, carbs, fat, unit = 'g', gps = 1]) => ({
    _id: `demo-food-${slug(name)}`,
    name,
    caloriesPer100g: kcal,
    proteinPer100g: protein,
    carbsPer100g: carbs,
    fatPer100g: fat,
    servingUnit: unit,
    gramsPerServing: gps,
    isDefault: true,
    userId: null,
    isRecipe: false,
    recipeIngredients: [],
}));

type ExerciseRow = [name: string, category: ExerciseCategory, muscles: MuscleGroup[]];

const EXERCISE_ROWS: ExerciseRow[] = [
    // Push
    ['Flat Barbell Bench Press', 'strength', ['chest', 'triceps', 'shoulders']],
    ['Incline Dumbbell Press', 'strength', ['chest', 'shoulders', 'triceps']],
    ['Dumbbell Flat Flyes', 'strength', ['chest']],
    ['Overhead Barbell Press', 'strength', ['shoulders', 'triceps']],
    ['Dumbbell Lateral Raise', 'strength', ['shoulders']],
    ['Cable Tricep Pushdown', 'strength', ['triceps']],
    ['Skull Crushers', 'strength', ['triceps']],
    ['Push-Up', 'bodyweight', ['chest', 'triceps', 'shoulders']],
    ['Dips', 'bodyweight', ['chest', 'triceps']],
    // Pull
    ['Barbell Bent-Over Row', 'strength', ['lats', 'upper_back', 'biceps']],
    ['Lat Pulldown', 'strength', ['lats', 'biceps']],
    ['Seated Cable Row', 'strength', ['upper_back', 'lats', 'biceps']],
    ['Face Pull', 'strength', ['shoulders', 'upper_back', 'traps']],
    ['Barbell Curl', 'strength', ['biceps', 'forearms']],
    ['Hammer Curl', 'strength', ['biceps', 'forearms']],
    ['Barbell Shrug', 'strength', ['traps']],
    ['Deadlift', 'strength', ['hamstrings', 'glutes', 'lower_back', 'traps']],
    ['Wrist Curl', 'strength', ['forearms']],
    ['Pull-Up', 'bodyweight', ['lats', 'biceps', 'upper_back']],
    // Legs
    ['Barbell Back Squat', 'strength', ['quads', 'glutes', 'hamstrings']],
    ['Romanian Deadlift', 'strength', ['hamstrings', 'glutes', 'lower_back']],
    ['Leg Press', 'strength', ['quads', 'glutes']],
    ['Walking Lunges', 'strength', ['quads', 'glutes', 'hamstrings']],
    ['Lying Leg Curl', 'strength', ['hamstrings']],
    ['Leg Extension', 'strength', ['quads']],
    ['Standing Calf Raise', 'strength', ['calves']],
    ['Hip Thrust', 'strength', ['glutes', 'hamstrings']],
    ['Goblet Squat', 'strength', ['quads', 'glutes']],
    // Core
    ['Plank', 'bodyweight', ['abs', 'obliques']],
    ['Hanging Leg Raise', 'bodyweight', ['abs']],
    ['Russian Twist', 'bodyweight', ['obliques', 'abs']],
    ['Cable Crunch', 'strength', ['abs']],
    ['Back Extension', 'bodyweight', ['lower_back', 'glutes']],
    // Cardio
    ['Running', 'cardio', ['quads', 'hamstrings', 'calves']],
    ['Cycling', 'cardio', ['quads', 'calves']],
    ['Rowing Machine', 'cardio', ['lats', 'upper_back', 'quads']],
    ['Jump Rope', 'cardio', ['calves']],
    ['Stair Climber', 'cardio', ['quads', 'glutes', 'calves']],
    ['Brisk Walking', 'cardio', ['calves', 'quads']],
];

export const DEMO_EXERCISES: DemoExercise[] = EXERCISE_ROWS.map(([name, category, muscleGroups]) => ({
    _id: `demo-ex-${slug(name)}`,
    name,
    category,
    muscleGroups,
    isDefault: true,
    userId: null,
}));

/** Stable ids the seed, tour and scripted assistant refer to. */
export const DEMO_IDS = {
    food: {
        chickenBreast: 'demo-food-chicken-breast',
        brownRice: 'demo-food-brown-rice',
        oats: 'demo-food-rolled-oats',
        milk: 'demo-food-milk',
        banana: 'demo-food-banana',
        boiledEgg: 'demo-food-boiled-egg',
        greekYogurt: 'demo-food-greek-yogurt',
        whey: 'demo-food-whey-protein',
    },
    exercise: {
        bench: 'demo-ex-flat-barbell-bench-press',
    },
} as const;
