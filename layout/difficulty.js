// 難易度の調整を行うための関数を定義する

const DIFFICULTY = {
  normal: {
    startMoneyRate: 1,
    goalMoneyRate: 1,
    goalRep: 200,
    goalBigSuccess: 3,
    projectNeedRate: 1,
    midUnlockSkill: 40,
    highUnlockSkill: 65
  },
  hard: {
    startMoneyRate: 0.9,
    goalMoneyRate: 1.1,
    goalRep: 400,
    goalBigSuccess: 7,
    projectNeedRate: 1.2,
    midUnlockSkill: 55,
    highUnlockSkill: 75
  },
  expert: {
    startMoneyRate: 0.8,
    goalMoneyRate: 1.25,
    goalRep: 500,
    goalBigSuccess: 10,
    projectNeedRate: 1.5,
    midUnlockSkill: 65,
    highUnlockSkill: 85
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