const express = require('express');
const { body } = require('express-validator');
const authService = require('../services/authService');
const authenticate = require('../middleware/authenticate');
const validateRequest = require('../middleware/validateRequest');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

const patientFields = [
  body('patient.age').optional({ nullable: true }).isInt({ min: 0, max: 130 }).withMessage('Age must be between 0 and 130'),
  body('patient.gender').optional({ nullable: true }).isIn(['Male', 'Female', 'Other']).withMessage('Gender is invalid'),
  body('patient.blood_group').optional({ nullable: true }).isLength({ max: 10 }).withMessage('Blood group is too long'),
];

router.post('/register', [
  body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Name must be between 2 and 120 characters'),
  body('email').trim().isEmail().withMessage('Enter a valid email address').isLength({ max: 150 }),
  body('password').isString().isLength({ min: 6, max: 72 }).withMessage('Password must be between 6 and 72 characters'),
  body('phone').matches(/^\d{10}$/).withMessage('Phone number must contain exactly 10 digits'),
  ...patientFields,
  validateRequest,
], asyncHandler(async (req, res) => {
  const result = await authService.register(req.body);
  res.status(201).json(result);
}));

router.post('/login', [
  body('email').trim().isEmail().withMessage('Enter a valid email address'),
  body('password').isString().notEmpty().withMessage('Password is required'),
  body('role').optional().isIn(['ADMIN', 'DOCTOR', 'PATIENT', 'PHARMACIST']).withMessage('Role is invalid'),
  validateRequest,
], asyncHandler(async (req, res) => {
  res.json(await authService.login(req.body));
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const user = await authService.getUserProfile(req.user.id);
  if (!user.isActive) {
    const AppError = require('../utils/AppError');
    throw new AppError('This account is inactive', 403);
  }
  res.json({ user });
}));

module.exports = router;
