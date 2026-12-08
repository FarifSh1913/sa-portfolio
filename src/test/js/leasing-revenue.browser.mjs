// Browser regression test, no npm dependencies. Requires Node 22+, running application
// and Chrome --headless=new --remote-debugging-port=9235 with an isolated user-data-dir.
// Run: node src/test/js/leasing-revenue.browser.mjs [application URL] [CDP URL]
// Financial fixtures exist only in this test. All monitoring requests are intercepted.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const base = process.argv[2] || 'http://127.0.0.1:8096';
const debug = process.argv[3] || 'http://127.0.0.1:9235';
const page = await (await fetch(`${debug}/json/new?about:blank`, {method:'PUT'})).json();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve,reject) => { ws.onopen=resolve; ws.onerror=reject; });
let sequence=0;
const pending=new Map(), errors=[];
ws.onmessage=event => {
    const data=JSON.parse(event.data);
    if (data.id) {
        const task=pending.get(data.id); pending.delete(data.id);
        if (data.error) task.reject(new Error(JSON.stringify(data.error))); else task.resolve(data.result);
    } else if (data.method==='Runtime.exceptionThrown') errors.push(data.params.exceptionDetails.text);
    else if (data.method==='Runtime.consoleAPICalled' && data.params.type==='error') errors.push(JSON.stringify(data.params.args));
};
const send=(method,params={}) => new Promise((resolve,reject) => { const id=++sequence; pending.set(id,{resolve,reject}); ws.send(JSON.stringify({id,method,params})); });
const evaluate=async expression => {
    const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
};
const settle=()=>evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
const summary=()=>evaluate(`document.querySelector('.lm-revenue-stats')?.textContent || ''`);
const axis=()=>evaluate(`[...document.querySelectorAll('.lm-chart text')].map(n=>n.textContent)`);
const history=values=>values.map((amount,index)=>({period:String(2010+index),amount}));
async function render(data,client='FIXTURE-A') {
    await evaluate(`window.fixture=${JSON.stringify(data)}; window.fixtureDelay=false;
        document.getElementById('lm-client-id').value=${JSON.stringify(client)};
        document.getElementById('lm-client-id').dispatchEvent(new Event('input'));
        document.getElementById('lm-client-form').dispatchEvent(new Event('submit',{cancelable:true}));`);
    for (let i=0;i<100;i++) {
        if (!await evaluate(`document.getElementById('lm-refresh').disabled`)) break;
        await new Promise(resolve=>setTimeout(resolve,20));
    }
    await settle();
    assert.equal(await evaluate(`document.getElementById('lm-refresh').disabled`),false);
    assert.equal(await evaluate(`/NaN|Infinity/.test(document.getElementById('lm-revenue').textContent + (document.querySelector('.lm-chart')?.outerHTML || ''))`),false);
}
async function tip(key='End') {
    await evaluate(`(() => { const hit=document.querySelector('.lm-revenue-hit'); hit.focus(); hit.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true})); })()`);
    return evaluate(`document.querySelector('.lm-revenue-tooltip').textContent`);
}
async function capture(path) {
    await evaluate("document.querySelector('.lm-revenue-panel').scrollIntoView({block:'center',behavior:'instant'})");
    await new Promise(resolve=>setTimeout(resolve,500));
    const clip=await evaluate(`(() => {const r=document.querySelector('.lm-revenue-panel').getBoundingClientRect(); return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1};})()`);
    const image=await send('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true});
    await writeFile(path,Buffer.from(image.data,'base64'));
}
async function bounds() {
    assert.equal(await evaluate(`(() => {
        const svg=document.querySelector('.lm-chart'), box=svg.getBoundingClientRect();
        return [...svg.querySelectorAll('text')].every(node=>{const r=node.getBoundingClientRect(); return r.left>=box.left-1 && r.right<=box.right+1;});
    })()`),true,'All chart labels must fit');
    assert.equal(await evaluate(`document.querySelector('.lm-revenue-stage').scrollWidth <= document.querySelector('.lm-revenue-stage').clientWidth+1`),true);
    assert.equal(await evaluate(`(() => {
        const labels=[...document.querySelectorAll('.lm-chart > text')].filter(n=>n.getAttribute('y')===String(Number(document.querySelector('.lm-chart').viewBox.baseVal.height)-12));
        return labels.every((n,i)=>!i || labels[i-1].getBoundingClientRect().right < n.getBoundingClientRect().left);
    })()`),true,'X labels must not overlap');
}
try {
    await send('Runtime.enable'); await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`
        window.fixture=[]; window.monitoringCalls=0;
        const originalFetch=window.fetch.bind(window);
        window.fetch=(url,options)=>{
            if (String(url).includes('/api/integration/leasing-monitoring')) {
                window.monitoringCalls++;
                const clientId=JSON.parse(options.body).clientId;
                const payload={requestId:crypto.randomUUID(),client:{clientId,name:'Browser fixture'},leasingPayments:[],creditActivities:[],clientActivity:{revenueHistory:window.fixture},integration:{status:'SUCCESS'}};
                const response=()=>new Response(JSON.stringify(payload),{status:200,headers:{'Content-Type':'application/json'}});
                if (window.fixtureDelay) return new Promise(resolve=>{window.releaseFixture=()=>resolve(response());});
                return Promise.resolve(response());
            }
            return originalFetch(url,options);
        };`});
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:`${base}/section/leasing-monitoring`});
    for (let i=0;i<100;i++) {
        if (await evaluate(`document.readyState==='complete' && !!document.getElementById('lm-client-form')`)) break;
        await new Promise(resolve=>setTimeout(resolve,50));
    }
    await render([{period:'2012',amount:1800000},{period:'2010',amount:1000000},{period:'2011',amount:1200000}]);
    assert.match(await summary(),/Рост/); assert.match(await summary(),/50/);
    assert.match(await tip(),/600.*000,00/); assert.match(await tip(),/50/);
    assert.equal(await evaluate(`document.querySelectorAll('.lm-revenue-line').length`),1);
    assert.equal(await evaluate(`document.querySelectorAll('.lm-revenue-area').length`),1);
    assert.deepEqual((await axis()).filter(x=>/^201\d$/.test(x)),['2010','2011','2012']);
    await bounds();
    await render(history([1000,750])); assert.match(await summary(),/Снижение/); assert.match(await tip(),/-25/);
    await render(history([1000,1000])); assert.match(await summary(),/Без изменений/); assert.match(await tip(),/0\s?%/);
    await render(history([0,1500])); assert.match(await summary(),/Не рассчитывается/); assert.match(await tip(),/равна нулю/);
    await render(history([-1000,-500])); assert.match(await summary(),/Рост/); assert.match(await tip(),/-50/);
    await render(history([0,0])); assert.match(await summary(),/Без изменений/); await bounds();
    await render(history([4567.89]));
    assert.equal(await evaluate(`document.querySelectorAll('.lm-revenue-line').length`),0);
    assert.equal(await evaluate(`document.querySelectorAll('.lm-revenue-point').length`),1);
    assert.match(await summary(),/Недостаточно данных/); assert.match(await tip(),/4.*567,89/); await bounds();
    for (const empty of [null,[]]) {
        await render(empty); assert.equal(await evaluate(`document.querySelector('.lm-chart')`),null);
        assert.match(await evaluate(`document.getElementById('lm-revenue').textContent`),/История выручки отсутствует/);
    }
    await render(history([100,null,300,'invalid']));
    assert.match(await summary(),/Нет данных/); assert.match(await tip(),/Нет данных предыдущего периода/);
    assert.equal(await evaluate(`document.querySelectorAll('.lm-revenue-point').length`),2);
    await render(history(['invalid',null]));
    assert.match(await evaluate(`document.getElementById('lm-revenue').textContent`),/некорректные данные/);
    for (const [scale,unit] of [[1000,'тыс.'],[1000000,'млн'],[1000000000,'млрд']]) {
        await render(history([scale,scale*2.5,scale*3.7]));
        assert.ok((await axis()).some(label=>label.includes(unit))); await bounds();
        assert.ok((await axis()).every(label=>label.length<18));
    }
    await render(history([.01,.03,.07])); await bounds();
    const many=Array.from({length:1000},(_,i)=>({period:String(1000+i),amount:1000000+Math.sin(i/20)*200000+i*1000}));
    await render(many); await bounds();
    assert.equal(await evaluate(`document.querySelectorAll('#lm-revenue ul li').length`),1000);
    assert.match(await tip('Home'),/1000/); assert.match(await tip('ArrowRight'),/1001/); assert.match(await tip('End'),/1999/);
    const calls=await evaluate('window.monitoringCalls');
    for (const width of [768,390,320]) {
        await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false}); await settle(); await bounds();
    }
    assert.equal(await evaluate('window.monitoringCalls'),calls,'Resizing must not request data');
    await render(history([123456789012.34])); await bounds();
    await render(history([1000000,1200000,1800000]));
    await evaluate(`document.querySelector('.lm-revenue-panel').scrollIntoView({block:'center',behavior:'instant'})`);
    const point=await evaluate(`(() => {const r=document.querySelector('.lm-revenue-hit').getBoundingClientRect(); return {x:r.right-2,y:r.top+r.height/2};})()`);
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
    assert.equal(await evaluate(`document.querySelector('.lm-revenue-tooltip').hidden`),false,'Hover opens tooltip');
    assert.match(await evaluate(`document.querySelector('.lm-revenue-tooltip').textContent`),/2012/);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await evaluate(`document.querySelector('.lm-revenue-tooltip').hidden`),false,'Tooltip stays visible after touch');
    await capture('/private/tmp/leasing-revenue-mobile.png');
    await evaluate(`window.fixtureDelay=true; document.getElementById('lm-client-id').value='FIXTURE-B'; document.getElementById('lm-client-id').dispatchEvent(new Event('input')); document.getElementById('lm-client-form').dispatchEvent(new Event('submit',{cancelable:true}));`);
    assert.equal(await evaluate(`document.querySelector('.lm-chart')`),null,'Old chart must disappear during loading');
    await render(history([50,25]),'FIXTURE-C'); assert.match(await summary(),/Снижение/);
    await evaluate('window.releaseFixture()'); await settle(); assert.match(await summary(),/Снижение/);
    assert.match(await evaluate(`document.getElementById('lm-client').textContent`),/FIXTURE-C/);
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
    await render(history([120000000,165000000,155000000,210000000]));
    await settle();
    await tip();
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.lm-revenue-drawing')).animationName"),'none');
    await capture('/private/tmp/leasing-revenue-desktop.png');
    await evaluate(`document.querySelector('.lm-revenue-hit').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);
    assert.equal(await evaluate(`document.querySelector('.lm-revenue-tooltip').hidden`),true);
    assert.deepEqual(errors,[],'No browser exceptions or console errors');
    console.log('PASS: growth, decline, unchanged, zero baseline, negative values, one/two/many periods, empty/null/invalid history, sorted periods, RUB formatting, compact axes, keyboard tooltips, responsive labels, client switch and stale response, no extra requests, no browser errors.');
} finally {
    await send('Page.close'); ws.close();
}
