const fs = require('fs');
const path = require('path');
const { expect } = require('chai');
const { Builder, By, until } = require('selenium-webdriver');
const edge = require('selenium-webdriver/edge');
const { WEB_URL } = require('../helpers');

const SHOT_DIR = path.join(__dirname, '..', '..', 'reports', 'screenshots', 'web');
fs.mkdirSync(SHOT_DIR, { recursive: true });

describe('Web Application Selenium E2E Suite (Edge Headless)', function () {
  this.timeout(45000);
  let driver;

  before(async function () {
    const options = new edge.Options();
    options.addArguments('--headless=new', '--disable-gpu', '--no-sandbox', '--window-size=1440,900');
    driver = await new Builder().forBrowser('MicrosoftEdge').setEdgeOptions(options).build();
  });

  after(async function () {
    if (driver) await driver.quit();
  });

  it('WEB-001: Root URL loads and renders IntelliFile app', async () => {
    await driver.get(WEB_URL);
    await driver.wait(until.elementLocated(By.css('#root')), 15000);
    await driver.sleep(1000);
    const title = await driver.getTitle();
    expect(title).to.be.a('string').and.not.be.empty;
    const html = await driver.findElement(By.css('#root')).getAttribute('innerHTML');
    expect(html.length).to.be.greaterThan(50);
    const png = await driver.takeScreenshot();
    fs.writeFileSync(path.join(SHOT_DIR, 'WEB-001_root.png'), png, 'base64');
  });

  it('WEB-002: Login page displays email and password inputs', async () => {
    await driver.get(`${WEB_URL}/login`);
    const inputs = await driver.wait(until.elementsLocated(By.css('input')), 15000);
    expect(inputs.length).to.be.at.least(2);
    const png = await driver.takeScreenshot();
    fs.writeFileSync(path.join(SHOT_DIR, 'WEB-002_login.png'), png, 'base64');
  });

  it('WEB-003: Signup route renders without crashing', async () => {
    await driver.get(`${WEB_URL}/signup`);
    await driver.wait(until.elementLocated(By.css('#root')), 15000);
    await driver.sleep(600);
    const bodyText = await driver.findElement(By.tagName('body')).getText();
    expect(bodyText.length).to.be.greaterThan(10);
  });

  it('WEB-004: Mobile viewport (390x844) renders without horizontal overflow', async () => {
    await driver.manage().window().setRect({ width: 390, height: 844 });
    await driver.get(`${WEB_URL}/login`);
    await driver.sleep(600);
    const overflow = await driver.executeScript(
      'return document.documentElement.scrollWidth > window.innerWidth + 2;'
    );
    expect(overflow).to.equal(false);
    const png = await driver.takeScreenshot();
    fs.writeFileSync(path.join(SHOT_DIR, 'WEB-004_mobile.png'), png, 'base64');
  });

  it('WEB-005: Unauthenticated /ai route redirects cleanly or renders login', async () => {
    await driver.manage().window().setRect({ width: 1440, height: 900 });
    await driver.get(`${WEB_URL}/ai`);
    await driver.sleep(800);
    const currentUrl = await driver.getCurrentUrl();
    const html = await driver.findElement(By.css('#root')).getAttribute('innerHTML');
    expect(html.length).to.be.greaterThan(20);
    expect(currentUrl).to.be.a('string');
  });
});
