const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const source=readFileSync('src/main/resources/static/js/catalog-pricing.js','utf8');
const context=vm.createContext({});
vm.runInContext(source.slice(source.indexOf('function equalField('),source.indexOf('function historyIndicator(')),context);
test('decimal representations compare equally, null and empty stay distinct',()=>{
    for(const amount of [550,550.0,'550.0','5.5E+2'])assert.equal(context.equalField('amount',550,amount),true);
    assert.equal(context.equalField('amount',450,550),false);
    assert.equal(context.equalField('amount',null,0),false);
    assert.equal(context.equalField('amount','',0),false);
    assert.equal(context.equalField('unit',null,''),false);
});
test('selects latest and nearest previous version only for the selected price identity',()=>{
    const selected={productId:'product',priceTypeId:'type'};
    const rows=[{...selected,version:1,amount:450},{...selected,version:2,amount:550},{...selected,priceTypeId:'other',version:3},{...selected,productId:'other',version:4}];
    const [current,previous]=context.selectVersions(rows,'prices',selected);
    assert.equal(current.version,2);assert.equal(previous.version,1);
    assert.equal(current.amount,550);assert.equal(previous.amount,450);
    assert.equal(context.selectVersions([rows[1]],'prices',selected)[1],undefined);
});
