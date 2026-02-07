const express = require('express');
const excelRoutes = require('./routes/excel.routes');

const app = express();
app.use(express.json()) 
app.use('/api/excel', excelRoutes);

module.exports = app;
