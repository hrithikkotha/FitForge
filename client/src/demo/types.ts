// Shapes of the demo backend's records. They mirror the mongoose models in
// server/models/*.js so the real pages receive exactly what the API returns.

export type MuscleGroup =
    | 'chest' | 'shoulders' | 'triceps' | 'biceps' | 'forearms'
    | 'abs' | 'obliques' | 'quads' | 'hamstrings' | 'calves'
    | 'glutes' | 'lats' | 'upper_back' | 'lower_back' | 'traps';

/** Same order as the server's allMuscles list in routes/analytics.js. */
export const ALL_MUSCLES: MuscleGroup[] = [
    'chest', 'shoulders', 'triceps', 'biceps', 'forearms',
    'abs', 'obliques', 'quads', 'hamstrings', 'calves',
    'glutes', 'lats', 'upper_back', 'lower_back', 'traps',
];

export type ExerciseCategory = 'strength' | 'cardio' | 'bodyweight';
export type ServingUnit = 'g' | 'ml' | 'piece' | 'slice' | 'scoop' | 'tbsp' | 'cup' | 'serving';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export interface DemoExercise {
    _id: string;
    name: string;
    category: ExerciseCategory;
    muscleGroups: MuscleGroup[];
    isDefault: boolean;
    userId: string | null;
}

export interface DemoRecipeIngredient {
    ingredientId: string;
    quantity: number;
    servingUnit: string;
}

export interface DemoFood {
    _id: string;
    name: string;
    caloriesPer100g: number;
    proteinPer100g: number;
    carbsPer100g: number;
    fatPer100g: number;
    servingUnit: ServingUnit;
    gramsPerServing: number;
    isDefault: boolean;
    userId: string | null;
    isRecipe: boolean;
    recipeIngredients: DemoRecipeIngredient[];
    isAiEstimated?: boolean;
    aiEstimateNote?: string | null;
}

export interface DemoSet {
    reps: number;
    weight: number;
}

export interface DemoWorkoutEntry {
    exerciseId: string;
    sets: DemoSet[];
    duration: number;
    distance: number;
    caloriesBurned: number;
}

export interface DemoWorkout {
    _id: string;
    userId: string;
    date: string;
    title: string;
    duration: number;
    notes: string;
    entries: DemoWorkoutEntry[];
    createdAt: string;
    updatedAt: string;
}

export interface DemoMeal {
    _id: string;
    userId: string;
    date: string;
    mealType: MealType;
    foodItemId: string;
    foodName: string;
    quantity: number;
    servingUnit: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    createdAt: string;
    updatedAt: string;
}

export interface DemoWeight {
    _id: string;
    userId: string;
    date: string;
    weight: number;
    notes: string;
    timeOfDay: TimeOfDay;
    createdAt: string;
    updatedAt: string;
}

export interface DemoProfile {
    _id: string;
    username: string;
    email: string;
    displayName: string;
    currentWeight: number;
    goalWeight: number;
    weightGoalType: 'lose' | 'gain' | 'maintain';
    targetWeeklyChange: number;
    activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
    gender: 'male' | 'female' | 'other';
    height: number;
    age: number;
    dailyCalorieGoal: number;
    role: 'user';
    status: 'active';
    gymName: string;
    adminId: null;
    emailVerified: boolean;
}

export interface DemoState {
    version: 1;
    sessionId: string;
    counter: number;
    profile: DemoProfile;
    workouts: DemoWorkout[];
    meals: DemoMeal[];
    weights: DemoWeight[];
    customFoods: DemoFood[];
    customExercises: DemoExercise[];
}
