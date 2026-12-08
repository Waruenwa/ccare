const authService = require("../services/auth.service");

async function login(req, res, next) {
  try {
    const result = await authService.loginStaff(req.body);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

async function me(req, res, next) {
  try {
    return res.status(200).json({
      user: req.user,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  login,
  me,
};
