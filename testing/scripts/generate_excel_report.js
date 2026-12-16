const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

async function generate() {
  const jsonPath = path.join(__dirname, '..', 'reports', 'html', 'report.json');
  const outPath = path.join(__dirname, '..', 'reports', 'excel', 'IntelliFile_Test_Report.xlsx');

  if (!fs.existsSync(jsonPath)) {
    throw new Error('report.json not found. Run npm test first.');
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const report = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const wb = new ExcelJS.Workbook();

  const summary = wb.addWorksheet('Summary');
  summary.columns = [{ header: 'Metric', key: 'k', width: 28 }, { header: 'Value', key: 'v', width: 20 }];
  summary.addRows([
    { k: 'Total Suites', v: report.stats.suites },
    { k: 'Total Tests', v: report.stats.tests },
    { k: 'Passed', v: report.stats.passes },
    { k: 'Failed', v: report.stats.failures },
    { k: 'Pending', v: report.stats.pending },
    { k: 'Duration (ms)', v: report.stats.duration },
  ]);

  const cases = wb.addWorksheet('Test Cases');
  cases.columns = [
    { header: 'Suite', key: 'suite', width: 34 },
    { header: 'Test Case', key: 'title', width: 58 },
    { header: 'Status', key: 'state', width: 12 },
    { header: 'Duration (ms)', key: 'duration', width: 14 },
    { header: 'Error', key: 'err', width: 50 },
  ];

  function collect(suite, parentTitle = '') {
    const suiteTitle = parentTitle ? `${parentTitle} > ${suite.title}` : suite.title;
    for (const t of suite.tests || []) {
      cases.addRow({
        suite: suiteTitle,
        title: t.title,
        state: t.state || (t.pass ? 'passed' : 'failed'),
        duration: t.duration || 0,
        err: t.err && t.err.message ? t.err.message : '',
      });
    }
    for (const child of suite.suites || []) {
      collect(child, suiteTitle);
    }
  }

  for (const r of report.results || []) {
    collect(r);
  }

  try {
    await wb.xlsx.writeFile(outPath);
    console.log('Excel report generated:', outPath);
  } catch (err) {
    if (err && err.code === 'EBUSY') {
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const fallback = path.join(__dirname, '..', 'reports', 'excel', `IntelliFile_Test_Report_${ts}.xlsx`);
      await wb.xlsx.writeFile(fallback);
      console.log('Excel file locked; generated fallback:', fallback);
    } else {
      throw err;
    }
  }
}

generate().catch((e) => {
  console.error(e);
  process.exit(1);
});
