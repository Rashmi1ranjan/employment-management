const db = require('../config/db');
const readExcel = require('../utils/excelReader');
const chunkArray = require('../utils/chunkArray');

function jsDateToExcelSerial(dateStr) {
    let date;

    // handle DD-MM-YYYY
    if (dateStr.includes('-')) {
        const [dd, mm, yyyy] = dateStr.split('-');
        date = new Date(`${yyyy}-${mm}-${dd}`);
    } else {
        date = new Date(dateStr);
    }

    const excelEpoch = new Date(1899, 11, 30);
    return Math.floor((date - excelEpoch) / 86400000);
}
const getRowKey = (row) => {
    return [
        row.Employee,
        row.Location,
        row.Sex,
        row.Salary,
        row['Date Hired'],
        row.Exempt
    ]
        .map(v => String(v).trim())
        .join('|');
};




exports.uploadExcel = async (req, res) => {
    try {
       
        const excelData = readExcel(req.file.path);

        // REMOVE DUPLICATES INSIDE EXCEL
        const seen = new Set();
        const uniqueExcelData = [];

        for (const row of excelData) {
            const key = getRowKey(row);

            if (!seen.has(key)) {
                seen.add(key);
                uniqueExcelData.push(row);
            }
        }
        const BATCH_SIZE = 100;
        const batches = chunkArray(uniqueExcelData, BATCH_SIZE);

        let inserted = 0;
        let duplicateRecords = [];

        for (const batch of batches) {
            for (const row of batch) {
                const checkSql = `
              SELECT * FROM employees
              WHERE employee = ?
                AND location = ?
                AND sex = ?
                AND salary = ?
                AND date_hired = ?
                AND exempt = ?
            `;

                const checkValues = [
                    row.Employee,
                    row.Location,
                    row.Sex,
                    row.Salary,
                    row['Date Hired'],
                    row.Exempt
                ];
                const hasInvalidValue = checkValues.some(
                    v => v === null || v === undefined || String(v).trim() === ''
                );
                if (hasInvalidValue) {
                    //skip
                    continue;
                }

                const existing = await new Promise((resolve, reject) => {
                    db.query(checkSql, checkValues, (err, result) => {
                        if (err) return reject(err);
                        resolve(result);
                    });
                });
                if (existing.length > 0) {
                    // DUPLICATE FOUND
                    duplicateRecords.push({
                        employee: row.Employee,
                        location: row.Location,
                        sex: row.Sex,
                        salary: row.Salary,
                        date_hired: row['Date Hired'],
                        exempt: row.Exempt
                    });
                    continue;
                }

                // INSERT UNIQUE RECORD
                const insertSql = `
              INSERT INTO employees
              (employee, location, sex, salary, date_hired, exempt)
              VALUES (?, ?, ?, ?, ?, ?)
            `;

                await new Promise((resolve, reject) => {
                    //console.log(checkValues)
                    db.query(insertSql, checkValues, (err) => {
                        if (err) return reject(err);
                        inserted++;
                        resolve();
                    });
                });
            }
            // stop sleep
            await new Promise((resolve,reject)=>{
                setTimeout(()=>{resolve()},2000)
            })
        }

        return res.status(200).json({
            message: 'Excel upload completed',
            totalRecords: excelData.length,
            recordsInserted: inserted,
            duplicateCount: duplicateRecords.length,
            duplicateRecords
        });

    } catch (err) {
        console.log(err)
        return res.status(500).json({ error: err.message });
    }
};


exports.searchEmployees = async (req, res) => {
    try {
        const { name, dateHired } = req.query;

        if (!name && !dateHired) {
            return res.status(400).json({
                message: 'Please provide name or dateHired'
            });
        }

        let sql = `SELECT * FROM employees WHERE 1=1`;
        let values = [];

        if (name) {
            sql += ` AND employee LIKE ?`;
            values.push(`%${name}%`);
        }

        if (dateHired) {
            const excelSerial = jsDateToExcelSerial(dateHired);
            sql += ` AND date_hired = ?`;
            values.push(excelSerial);
        }

        const data = await new Promise((resolve, reject) => {
            db.query(sql, values, (err, result) => {
                if (err) return reject(err);
                resolve(result);
            });
        });

        res.json({ total: data.length, data });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};




exports.updateEmployee = async (req, res) => {
    try {
        const { id, employee, location, salary } = req.body;

        if (!id) {
            return res.status(400).json({
                message: 'employee ID required'
            });
        }

        let sql = `UPDATE employees SET `;
        let values = [];
        let updates = [];

        if (employee) {
            updates.push(`employee = ?`);
            values.push(employee.trim());
        }

        if (location) {
            updates.push(`location = ?`);
            values.push(location.trim());
        }

        if (salary) {
            updates.push(`salary = ?`);
            values.push(Number(salary));
        }
        if (!employee && !salary && !location) {
            return res.status(400).json({
                message: "At least one value is required"
            });
        }


        sql += updates.join(', ');
        sql += ` WHERE id = ?`;
        values.push(id);

        const result = await new Promise((resolve, reject) => {
            db.query(sql, values, (err, result) => {
                if (err) return reject(err);
                resolve(result);
            });
        });

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: 'Employee not found'
            });
        }

        res.json({
            message: 'Employee updated successfully'
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};



