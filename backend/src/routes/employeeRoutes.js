/**
 * Employee Routes
 * Employee (user) management endpoints
 */
const express = require('express');
const employeeController = require('../controllers/employeeController');
const { requireJsonObject, validateId } = require('../middleware/validate');

const router = express.Router();

// GET /api/employees - List employees
router.get('/', employeeController.list);

// GET /api/employees/roles/list - Get all roles
router.get('/roles/list', employeeController.getRoles);

// GET /api/employees/permissions/list - Get all permissions
router.get('/permissions/list', employeeController.getPermissions);

// GET /api/employees/roles/:roleId/permissions - Get role permissions
router.get('/roles/:roleId/permissions', employeeController.getRolePermissions);

// POST /api/employees/roles/:roleId/permissions - Set role permissions
router.post('/roles/:roleId/permissions', requireJsonObject, employeeController.setRolePermissions);

// GET /api/employees/:id - Get employee detail
router.get('/:id', validateId(), employeeController.detail);

// POST /api/employees - Create employee
router.post('/', requireJsonObject, employeeController.create);

// PATCH /api/employees/:id - Update employee
router.patch('/:id', validateId(), requireJsonObject, employeeController.update);

// PATCH /api/employees/:id/password - Change password
router.patch('/:id/password', validateId(), requireJsonObject, employeeController.changePassword);

module.exports = router;