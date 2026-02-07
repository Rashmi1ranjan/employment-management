const xlsx = require('xlsx');

module.exports = (filePath) => {
    const workbook = xlsx.readFile(filePath);
    const sheet = workbook.SheetNames[0];
    return xlsx.utils.sheet_to_json(workbook.Sheets[sheet]);
};
