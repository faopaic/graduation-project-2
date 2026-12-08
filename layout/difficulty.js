// 難易度の調整を行うための関数を定義する

const DIFFICULTY = {
  normal: {
    startMoneyRate: 1,
    goalMoneyRate: 1,
    goalRep: 200,
    goalBigSuccess: 3,
    projectNeedRate: 1,
    midUnlockSkill: 40,
    highUnlockSkill: 65,
    levelNeedExp: { 2: 20, 3: 80, 4: 140, 5: 220 },
    projectUnlockGates: {
      2: { requiredLevel: 2, target: 5 },
      3: { requiredLevel: 3, target: 3 }
    }
  },
  hard: {
    startMoneyRate: 0.9,
    goalMoneyRate: 1.1,
    goalRep: 400,
    goalBigSuccess: 7,
    projectNeedRate: 1.2,
    midUnlockSkill: 55,
    highUnlockSkill: 75,
    levelNeedExp: { 2: 35, 3: 125, 4: 200, 5: 300 },
    projectUnlockGates: {
      2: { requiredLevel: 3, target: 8 },
      3: { requiredLevel: 4, target: 7 }
    }
  },
  expert: {
    startMoneyRate: 0.8,
    goalMoneyRate: 1.25,
    goalRep: 500,
    goalBigSuccess: 10,
    projectNeedRate: 1.5,
    midUnlockSkill: 65,
    highUnlockSkill: 85,
    levelNeedExp: { 2: 40, 3: 150, 4: 220, 5: 350 },
    projectUnlockGates: {
      2: { requiredLevel: 3, target: 10 },
      3: { requiredLevel: 5, target: 10 }
    }
  }
};


function getDifficultyConfig(difficulty) {
  return DIFFICULTY[difficulty] || DIFFICULTY.normal;
}

function applyRate(value, rate) {
  return Math.floor(value * rate);
}

function getStartMoney(baseMoney, difficulty) {
  const config = getDifficultyConfig(difficulty);
  return applyRate(baseMoney, config.startMoneyRate);
}

function getGoalMoney(baseMoney, difficulty) {
  const config = getDifficultyConfig(difficulty);
  return applyRate(baseMoney, config.goalMoneyRate);
}

function getGoalReputation(difficulty) {
  const config = getDifficultyConfig(difficulty);
  return config.goalRep;
}

function getGoalBigSuccess(difficulty) {
  const config = getDifficultyConfig(difficulty);
  return config.goalBigSuccess;
}

function getProjectNeed(value, difficulty) {
  const config = getDifficultyConfig(difficulty);
  return applyRate(value, config.projectNeedRate);
}

function getMidUnlockSkill(difficulty) {
  const config = getDifficultyConfig(difficulty);
  return config.midUnlockSkill;
}

function getHighUnlockSkill(difficulty) {
  const config = getDifficultyConfig(difficulty);
  return config.highUnlockSkill;
}

function getLevelNeedExp(level, difficulty) {
  const config = getDifficultyConfig(difficulty);
  return config.levelNeedExp[level] ?? 0;
}

function getProjectUnlockGate(difficulty, projectDifficulty) {
  const config = getDifficultyConfig(difficulty);
  return config.projectUnlockGates[projectDifficulty];
}