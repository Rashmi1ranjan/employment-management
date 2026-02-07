const express = require('express');
const router = express.Router();
const upload = require('../middleware/upload.middleware');
const controller = require('../controllers/excel.controller');

router.post('/upload', upload.single('file'), controller.uploadExcel);
router.get('/search', controller.searchEmployees);
router.put('/update', controller.updateEmployee)



module.exports = router;
