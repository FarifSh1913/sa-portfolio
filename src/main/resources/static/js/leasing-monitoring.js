(() => {
    'use strict';
    const root = document.getElementById('lm-root');
    if (!root) return;
    const $ = id => root.querySelector(`#lm-${id}`);
    const element = (tag, text, cls) => {
        const node = document.createElement(tag);
        if (text != null) node.textContent = String(text);
        if (cls) node.className = cls;
        return node;
    };
    const present = value => value !== null && value !== undefined && value !== '';
    const text = value => present(value) ? String(value) : '—';
    const money = value => typeof value === 'number' && Number.isFinite(value)
        ? new Intl.NumberFormat('ru-RU', {style:'currency', currency:'RUB', maximumFractionDigits:2}).format(value) : '—';
    const date = value => {
        if (!value) return '—';
        if (/^\d{4}$/.test(String(value))) return String(value);
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleDateString('ru-RU');
    };
    const labels = {COMPLETED:'Выполнено', IN_PROGRESS:'В работе', PLANNED:'Запланировано', OVERDUE:'Просрочено',
        PAID:'Оплачен', PENDING:'Ожидается', PARTIALLY_PAID:'Частично оплачен', SYNCHRONIZED:'Синхронизировано',
        SUCCESS:'Синхронизировано', RUNNING:'Выполняется', ERROR:'Ошибка', NO_DATA:'Нет данных', PARTIAL:'Частичные данные', ACTIVE:'Действующий', INACTIVE:'Неактивный'};
    const messageNames = {LEASING_PAYMENT:'Лизинговые платежи', CREDIT_ACTIVITY:'Кредитные мероприятия', CLIENT_ACTIVITY:'Деятельность клиента'};
    function badge(value) {
        const node = element('span', labels[value] || text(value), 'lm-badge');
        node.dataset.tone = ['SUCCESS','SYNCHRONIZED','COMPLETED','PAID','ACTIVE'].includes(value) ? 'success'
            : ['ERROR','OVERDUE'].includes(value) ? 'error' : ['IN_PROGRESS','RUNNING','PENDING','PARTIAL'].includes(value) ? 'pending' : 'neutral';
        return node;
    }
    let version = 0, monitoringController, searchVersion = 0, searchController, payments = [], credits = [], descending = true;
    function fields(target, entries) {
        target.replaceChildren();
        entries.forEach(([label, value]) => {
            const item = element('div', null, 'lm-field');
            item.append(element('span', label), element('strong', text(value)));
            target.append(item);
        });
    }
    function renderSummary(summary, activities, message) {
        const icons = [
            'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6',
            'M5 6c0-4 14-4 14 0s-14 4-14 0 M5 6v6c0 4 14 4 14 0V6 M5 12v6c0 4 14 4 14 0v-6',
            'M12 8v5 M12 16h.01 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
            'M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 13l3 3 5-6'
        ];
        const activityCount = Array.isArray(activities)
            ? `${activities.filter(item => item.status === 'COMPLETED').length} из ${activities.length} выполнено` : '—';
        const metrics = [
            ['Лизинговые договоры', present(summary?.activeContracts) ? `${summary.activeContracts} активных` : '—'],
            ['Остаток обязательств', money(summary?.totalDebt)],
            ['Просроченная задолженность', money(summary?.overdueAmount)],
            ['Кредитные мероприятия', activityCount]
        ];
        $('summary').replaceChildren();
        metrics.forEach(([label, value], index) => {
            const card = element('div', null, 'lm-metric'), icon = element('span', null, 'lm-metric-icon');
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            for (const [key, val] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key,val);
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d',icons[index]); svg.append(path); icon.append(svg);
            const content = element('div', null, 'lm-metric-text'); content.append(element('span',label),element('strong',value));
            if (message) content.append(element('small',message,'lm-metric-note'));
            card.append(icon,content); $('summary').append(card);
        });
    }
    async function request(url, options = {}, controller = new AbortController()) {
        let timedOut = false;
        const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 45000);
        try {
            const response = await fetch(url, {...options, headers:{Accept:'application/json', ...options.headers}, signal:controller.signal, cache:'no-store'});
            const raw = await response.text();
            let data;
            try { data = raw ? JSON.parse(raw) : null; }
            catch (_) { throw new Error(`Некорректный JSON от сервера (HTTP ${response.status}).`); }
            if (!response.ok) throw new Error(data?.message || `Ошибка запроса: HTTP ${response.status}.`);
            if (data === null) throw new Error('Сервер вернул пустой ответ.');
            return data;
        } catch (error) {
            if (timedOut) throw new Error('Время ожидания истекло. Повторите запрос.');
            if (error.name === 'AbortError') throw error;
            if (error instanceof TypeError) throw new Error('Сервер недоступен. Проверьте соединение и повторите запрос.');
            throw error;
        } finally { clearTimeout(timer); }
    }
    function busy(value) {
        $('refresh').disabled = value;
        $('refresh').textContent = value ? 'Получаем данные из АБС…' : 'Обновить данные из АБС';
        $('workspace').setAttribute('aria-busy', String(value));
    }
    function clearData(message = 'Нет данных') {
        payments = []; credits = [];
        for (const id of ['client','business']) $(id).textContent = message;
        $('client-title').textContent = 'Карточка корпоративного клиента';
        $('client-status').replaceChildren();
        renderSummary(null, null, message);
        for (const id of ['payments','credit','contract-detail']) $(id).replaceChildren();
        $('payments-state').textContent = message; $('credit-state').textContent = message;
        disposeRevenue();
        $('revenue').textContent = message === 'Нет данных' ? 'История выручки отсутствует' : message;
        $('sort').disabled = true;
        for (const type of ['status','contract']) {
            $(`${type}-filter`).replaceChildren(new Option(type === 'status' ? 'Все статусы' : 'Все договоры', ''));
            $(`${type}-filter-label`).hidden = true;
        }
        if ($('contract-dialog').open) $('contract-dialog').close();
        $('sync').textContent = 'Синхронизация не подтверждена';
        $('request-id').textContent = '';
    }
    function invalidate() {
        version++;
        monitoringController?.abort();
        busy(false); clearData();
        $('state').classList.remove('lm-error');
        $('state').textContent = 'Клиент изменен. Запросите актуальные данные.';
        $('exchange').textContent = 'Нет данных об обмене';
    }
    $('client-id').addEventListener('input', invalidate);
    function renderPayments() {
        $('payments').replaceChildren();
        const sorted = [...payments].sort((a,b) => {
            const left = Date.parse(a.paymentDate), right = Date.parse(b.paymentDate);
            if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : 0;
            if (!Number.isFinite(right)) return -1;
            return descending ? right - left : left - right;
        });
        for (const payment of sorted) {
            const row = element('tr'), contract = element('td');
            if (payment.contractNumber) {
                const button = element('button', payment.contractNumber, 'lm-contract-link');
                button.type = 'button';
                button.addEventListener('click', () => {
                    fields($('contract-detail'), [['Номер договора',payment.contractNumber],['Предмет лизинга',payment.subject],
                        ['Дата договора',date(payment.contractDate)],['Окончание договора',date(payment.endDate)],
                        ['Дата платежа',date(payment.paymentDate)],['Сумма платежа',money(payment.amount)],
                        ['Остаток задолженности',money(payment.remainingDebt)],['Статус',labels[payment.status] || payment.status]]);
                    $('contract-dialog').showModal();
                });
                contract.append(button);
            } else contract.textContent = '—';
            const status = element('td'); status.append(badge(payment.status));
            row.append(contract, element('td',date(payment.paymentDate)), element('td',money(payment.amount)), status, element('td',money(payment.remainingDebt)));
            $('payments').append(row);
        }
        $('sort').disabled = !payments.length;
        $('sort').textContent = descending ? 'Дата платежа: сначала новые' : 'Дата платежа: сначала старые';
        $('date-heading').setAttribute('aria-sort', descending ? 'descending' : 'ascending');
    }
    $('sort').addEventListener('click', () => { descending = !descending; renderPayments(); });
    function filters() {
        for (const [type, key] of [['status','status'],['contract','contractNumber']]) {
            const values = [...new Set(credits.map(item => item[key]).filter(present))];
            const select = $(`${type}-filter`);
            select.replaceChildren(new Option(type === 'status' ? 'Все статусы' : 'Все договоры', ''));
            values.forEach(value => select.add(new Option(type === 'status' ? labels[value] || value : value, value)));
            $(`${type}-filter-label`).hidden = !values.length;
        }
    }
    function renderCredits() {
        $('credit').replaceChildren();
        const selected = credits.filter(item => (!$('status-filter').value || item.status === $('status-filter').value)
            && (!$('contract-filter').value || item.contractNumber === $('contract-filter').value));
        for (const item of selected) {
            const row = element('tr'), status = element('td'); status.append(badge(item.status));
            row.append(element('td',text(item.contractNumber)), element('td',text(item.activity)), element('td',text(item.responsible)), element('td',date(item.dueDate)), status);
            $('credit').append(row);
        }
        $('credit-state').textContent = selected.length ? `Мероприятий: ${selected.length}` : 'Мероприятия не найдены';
    }
    $('status-filter').addEventListener('change', renderCredits);
    $('contract-filter').addEventListener('change', renderCredits);
    let disposeRevenue = () => {};
    function renderRevenue(history) {
        disposeRevenue();
        const target = $('revenue'); target.replaceChildren();
        if (!Array.isArray(history) || !history.length) { target.textContent = 'История выручки отсутствует'; return; }
        const numeric = value => typeof value === 'number' && Number.isFinite(value);
        const collator = new Intl.Collator('ru-RU', {numeric:true});
        const series = history.filter(item => item &&
            ((typeof item.period === 'string' && item.period.trim()) || numeric(item.period)))
            .map(item => ({period:String(item.period).trim(), amount:numeric(item.amount) ? item.amount : null}))
            .sort((a,b) => collator.compare(a.period,b.period));
        const valid = series.filter(item => item.amount !== null);
        if (!valid.length) { target.textContent = 'История выручки содержит некорректные данные'; return; }
        const rubles = new Intl.NumberFormat('ru-RU', {style:'currency',currency:'RUB',minimumFractionDigits:2,maximumFractionDigits:2});
        const signedRubles = new Intl.NumberFormat('ru-RU', {style:'currency',currency:'RUB',signDisplay:'exceptZero',maximumFractionDigits:2});
        const percent = new Intl.NumberFormat('ru-RU', {style:'percent',signDisplay:'exceptZero',maximumFractionDigits:2});
        const change = index => {
            const current = series[index]?.amount, previous = series[index-1]?.amount;
            if (!numeric(current) || !numeric(previous)) return {delta:null,ratio:null};
            const delta = current - previous;
            const ratio = previous === 0 ? null : delta / previous;
            return {delta:numeric(delta) ? delta : null,ratio:numeric(ratio) ? ratio : null};
        };
        const latest = series.at(-1), latestChange = change(series.length-1);
        const stats = element('div',null,'lm-revenue-stats');
        const metric = (label,value,tone) => {
            const node = element('div'); node.append(element('span',label),element('strong',value));
            if (tone) node.dataset.trend = tone;
            stats.append(node);
        };
        metric(`Выручка за последний отчетный период · ${latest.period}`, latest.amount === null ? 'Нет данных' : rubles.format(latest.amount));
        metric('Изменение к предыдущему периоду',latestChange.ratio === null ? 'Не рассчитывается' : percent.format(latestChange.ratio));
        const trend = latestChange.delta === null ? null : latestChange.delta > 0 ? 'up' : latestChange.delta < 0 ? 'down' : 'flat';
        metric('Динамика',trend === 'up' ? 'Рост' : trend === 'down' ? 'Снижение' : trend === 'flat' ? 'Без изменений' : 'Недостаточно данных',trend);
        const stage = element('div',null,'lm-revenue-stage');
        const tooltip = element('div',null,'lm-revenue-tooltip');
        tooltip.id = 'lm-revenue-tooltip'; tooltip.hidden = true; tooltip.setAttribute('role','tooltip');
        const hint = element('p','Наведите на точку или выберите период стрелками ← →. На сенсорном экране коснитесь графика.','lm-note');
        const accessible = element('ul',null,'visually-hidden');
        series.forEach((item,index) => {
            const diff = change(index);
            accessible.append(element('li',`${item.period}: ${item.amount === null ? 'нет данных' : rubles.format(item.amount)}${diff.delta === null ? '' : `; изменение ${signedRubles.format(diff.delta)}`}${diff.ratio === null ? '' : ` (${percent.format(diff.ratio)})`}`));
        });
        target.append(stats,stage,hint,accessible);
        if (valid.length !== history.length) target.append(element('p','Часть истории содержит некорректные значения. Изменение рассчитывается только при наличии данных за оба соседних периода.','lm-error'));
        const ns = 'http://www.w3.org/2000/svg';
        const svgNode = (tag,attrs,content) => {
            const node = document.createElementNS(ns,tag);
            Object.entries(attrs).forEach(([key,value]) => node.setAttribute(key,String(value)));
            if (content != null) node.textContent = content;
            return node;
        };
        let active = -1, frame = 0, previousWidth = 0, firstDraw = true;
        function draw() {
            const width = Math.max(1,stage.clientWidth), height = Math.round(Math.max(220,Math.min(300,width * .55)));
            previousWidth = width;
            stage.replaceChildren(); tooltip.hidden = true;
            const top = 24, bottom = height-38, plotHeight = bottom-top;
            // Decimal normalization avoids a fixed monetary range and preserves small values.
            const magnitude = valid.reduce((max,item) => Math.max(max,Math.abs(item.amount)),0);
            const divisor = magnitude ? (10 ** Math.floor(Math.log10(magnitude)) || magnitude) : 1;
            let low = 0, high = 0;
            valid.forEach(item => { low = Math.min(low,item.amount/divisor); high = Math.max(high,item.amount/divisor); });
            const intervals = Math.max(2,Math.floor(plotHeight/48));
            const roughStep = (high-low)/intervals;
            const order = roughStep ? 10 ** Math.floor(Math.log10(roughStep)) : 0;
            // Standard decimal nice-number rounding; these are ratios, not money intervals.
            const fraction = order ? roughStep/order : 0;
            const step = order * (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10);
            const start = step ? Math.floor(low/step) : 0, end = step ? Math.ceil(high/step) : 0;
            low = start*step; high = end*step;
            const axisFormat = new Intl.NumberFormat('ru-RU',{notation:'compact',maximumSignificantDigits:3});
            const ticks = Array.from({length:end-start+1},(_,index) => (start+index)*step);
            const labels = ticks.map(value => `${axisFormat.format(value*divisor)} ₽`);
            const svg = svgNode('svg',{viewBox:`0 0 ${width} ${height}`,class:'lm-chart',role:'group','aria-label':'Динамика годовой выручки'});
            const measuring = svgNode('text',{},''); svg.append(measuring); stage.append(svg);
            let labelWidth = 0;
            labels.forEach(label => { measuring.textContent = label; labelWidth = Math.max(labelWidth,measuring.getComputedTextLength()); });
            const left = Math.ceil(labelWidth)+14, right = Math.max(left+1,width-18);
            measuring.remove();
            const y = amount => high === low ? (top+bottom)/2 : top+(high-amount/divisor)/(high-low)*plotHeight;
            const x = index => series.length === 1 ? (left+right)/2 : left+index*(right-left)/(series.length-1);
            const baseline = y(0);
            ticks.forEach((value,index) => {
                const py = y(value*divisor);
                svg.append(svgNode('line',{x1:left,x2:right,y1:py,y2:py,class:value === 0 ? 'lm-chart-zero' : ''}),
                    svgNode('text',{x:left-10,y:py+4,'text-anchor':'end'},labels[index]));
            });
            const defs = svgNode('defs',{}), gradient = svgNode('linearGradient',{id:'lm-revenue-gradient',x1:0,y1:0,x2:0,y2:1});
            gradient.append(svgNode('stop',{offset:'0%','stop-color':'#0f5234','stop-opacity':'.24'}),
                svgNode('stop',{offset:'100%','stop-color':'#0f5234','stop-opacity':'.02'}));
            defs.append(gradient); svg.append(defs);
            const drawing = svgNode('g',{class:firstDraw ? 'lm-revenue-drawing lm-revenue-enter' : 'lm-revenue-drawing'});
            firstDraw = false;
            // Horizontal Bézier tangents keep each segment inside its actual endpoint values.
            let segment = [];
            const finishSegment = () => {
                if (segment.length > 1) {
                    let path = `M${segment[0].x},${segment[0].y}`;
                    for (let i=1;i<segment.length;i++) {
                        const a=segment[i-1],b=segment[i],middle=(a.x+b.x)/2;
                        path += ` C${middle},${a.y} ${middle},${b.y} ${b.x},${b.y}`;
                    }
                    drawing.append(svgNode('path',{d:`${path} L${segment.at(-1).x},${baseline} L${segment[0].x},${baseline} Z`,class:'lm-revenue-area'}),
                        svgNode('path',{d:path,class:'lm-revenue-line'}));
                }
                segment = [];
            };
            const points = [];
            series.forEach((item,index) => {
                if (item.amount === null) { finishSegment(); return; }
                const point = {x:x(index),y:y(item.amount),index}; segment.push(point); points.push(point);
            });
            finishSegment();
            // Dense histories retain the complete curve; visible markers are spaced to avoid a solid band.
            const markerStride = Math.max(1,Math.ceil(points.length/Math.max(1,(right-left)/14)));
            points.forEach((point,index) => {
                if (index % markerStride === 0 || index === points.length-1) drawing.append(svgNode('circle',{cx:point.x,cy:point.y,r:3.5,class:'lm-revenue-point'}));
            });
            svg.append(drawing);
            // Measure X labels and reduce their frequency instead of increasing the page width.
            const probe = svgNode('text',{},''); svg.append(probe);
            let maxPeriodWidth = 0;
            series.forEach(item => { probe.textContent=item.period; maxPeriodWidth=Math.max(maxPeriodWidth,probe.getComputedTextLength()); });
            probe.remove();
            const capacity = Math.max(1,Math.floor((right-left)/(maxPeriodWidth+22)));
            const stride = Math.max(1,Math.ceil((series.length-1)/capacity));
            let previousEnd = -Infinity;
            series.forEach((item,index) => {
                if (index % stride !== 0 && index !== series.length-1) return;
                const label = svgNode('text',{x:x(index),y:height-12,'text-anchor':index === 0 ? 'start' : index === series.length-1 ? 'end' : 'middle'},item.period);
                svg.append(label);
                const box = label.getBBox();
                if (box.x < previousEnd+12 || box.width > right-left) label.remove();
                else previousEnd=box.x+box.width;
            });
            const guide = svgNode('line',{x1:0,x2:0,y1:top,y2:bottom,class:'lm-revenue-guide',visibility:'hidden'});
            const selected = svgNode('circle',{r:5,class:'lm-revenue-selected',visibility:'hidden'});
            svg.append(guide,selected);
            const hit = svgNode('rect',{x:left,y:top,width:right-left,height:plotHeight,class:'lm-revenue-hit',tabindex:0,
                role:'slider','aria-label':'Отчетный период: используйте стрелки влево и вправо','aria-valuemin':1,'aria-valuemax':points.length,'aria-valuenow':1,'aria-describedby':tooltip.id});
            svg.append(hit); stage.append(tooltip);
            const hide = () => { tooltip.hidden=true; guide.setAttribute('visibility','hidden'); selected.setAttribute('visibility','hidden'); };
            const show = pointIndex => {
                active=Math.max(0,Math.min(points.length-1,pointIndex));
                const point=points[active],item=series[point.index],diff=change(point.index);
                tooltip.replaceChildren(element('strong',`Отчетный период · ${item.period}`),element('span',`Выручка: ${rubles.format(item.amount)}`));
                if (diff.delta !== null) tooltip.append(element('span',`Изменение: ${signedRubles.format(diff.delta)}`));
                if (diff.ratio !== null) tooltip.append(element('span',`Изменение, %: ${percent.format(diff.ratio)}`));
                if (diff.delta === null) tooltip.append(element('span','Нет данных предыдущего периода'));
                else if (diff.ratio === null) tooltip.append(element('span','Процент не рассчитывается: предыдущая выручка равна нулю'));
                tooltip.hidden=false;
                tooltip.style.left=`${Math.max(0,Math.min(width-tooltip.offsetWidth,point.x-tooltip.offsetWidth/2))}px`;
                tooltip.style.top=`${Math.max(0,point.y-tooltip.offsetHeight-14)}px`;
                guide.setAttribute('x1',point.x); guide.setAttribute('x2',point.x); guide.setAttribute('visibility','visible');
                selected.setAttribute('cx',point.x); selected.setAttribute('cy',point.y); selected.setAttribute('visibility','visible');
                hit.setAttribute('aria-valuenow',active+1); hit.setAttribute('aria-valuetext',tooltip.textContent);
            };
            const locate = event => {
                const px=(event.clientX-svg.getBoundingClientRect().left)*width/svg.getBoundingClientRect().width;
                // Binary search keeps pointer movement cheap for long histories.
                let lo=0,hi=points.length-1;
                while (lo<hi) { const mid=Math.floor((lo+hi)/2); if (points[mid].x<px) lo=mid+1; else hi=mid; }
                show(lo>0 && Math.abs(points[lo-1].x-px)<Math.abs(points[lo].x-px) ? lo-1 : lo);
            };
            hit.addEventListener('pointermove',locate);
            hit.addEventListener('pointerdown',locate);
            hit.addEventListener('pointerleave',event => { if (event.pointerType !== 'touch') hide(); });
            hit.addEventListener('focus',() => show(active < 0 ? points.length-1 : active));
            hit.addEventListener('blur',hide);
            hit.addEventListener('keydown',event => {
                if (event.key === 'Escape') { hide(); return; }
                if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
                event.preventDefault();
                show(event.key === 'Home' ? 0 : event.key === 'End' ? points.length-1 : active+(event.key === 'ArrowLeft' ? -1 : 1));
            });
            if (valid.length === 1) {
                const point=points[0];
                svg.append(svgNode('text',{x:point.x,y:Math.max(14,point.y-14),'text-anchor':'middle',class:'lm-chart-value'},rubles.format(series[point.index].amount)));
            }
        }
        const observer = new ResizeObserver(() => {
            if (Math.abs(stage.clientWidth-previousWidth)<1) return;
            cancelAnimationFrame(frame); frame=requestAnimationFrame(draw);
        });
        disposeRevenue = () => { observer.disconnect(); cancelAnimationFrame(frame); disposeRevenue=()=>{}; };
        draw(); observer.observe(stage);
    }
    function renderExchange(integration) {
        const target = $('exchange'); target.replaceChildren();
        const states = integration?.messageTypes;
        if (states && typeof states === 'object' && Object.keys(states).length) {
            for (const [key,label] of Object.entries(messageNames)) {
                const row = element('div',null,'lm-exchange-row');
                row.append(element('span',label), states[key] ? badge(states[key]) : element('span','Статус не передан'));
                target.append(row);
            }
        } else if (integration?.status) {
            const row = element('div',null,'lm-exchange-row'); row.append(element('span','Общий статус обмена'),badge(integration.status)); target.append(row);
        } else target.textContent = 'API не передал состояние обмена';
        if (integration?.synchronizedAt) {
            const parsed = new Date(integration.synchronizedAt);
            $('sync').textContent = Number.isNaN(parsed.getTime()) ? 'Время синхронизации некорректно' : `Синхронизация: ${parsed.toLocaleString('ru-RU')}`;
        }
    }
    function render(data) {
        const c = data.client;
        $('client-title').textContent = c.name || 'Корпоративный клиент';
        $('client-status').replaceChildren();
        if (c.status) $('client-status').append(badge(c.status));
        const servicePeriod = [c.serviceSince ? `С ${date(c.serviceSince)}` : null,
            c.serviceUntil ? `по ${date(c.serviceUntil)}` : null].filter(Boolean).join(' ') || '—';
        fields($('client'), [['Client ID',c.clientId],['ИНН',c.inn],['Отрасль',c.industry],
            ['Статус клиента',labels[c.status] || c.status],['Сегмент',c.segment],['Обслуживание',servicePeriod]]);
        renderSummary(data.summary, data.creditActivities);
        payments = data.leasingPayments || []; credits = data.creditActivities || [];
        renderPayments(); filters(); renderCredits();
        $('payments-state').textContent = data.leasingPayments == null ? 'Данные о платежах не переданы' : payments.length ? `Платежей: ${payments.length}` : 'Лизинговые платежи отсутствуют';
        if (data.creditActivities == null) $('credit-state').textContent = 'Данные о кредитных мероприятиях не переданы';
        const business = data.clientActivity;
        if (business) fields($('business'), [['Основной ОКВЭД',business.okved],['Вид деятельности',business.activity],
            ['Годовая выручка',money(business.annualRevenue)],['Количество сотрудников',business.employeeCount],
            ['Отчетный период',business.reportingPeriod],['Статус деятельности',labels[business.status] || business.status]]);
        else $('business').textContent = 'Данные о деятельности не переданы';
        renderRevenue(business?.revenueHistory); renderExchange(data.integration);
        const directionStates = data.integration?.messageTypes || {};
        if (directionStates.LEASING_PAYMENT === 'ERROR') $('payments-state').textContent = 'Источник сообщил об ошибке лизинговых платежей. Переданные записи могут быть неактуальны.';
        if (directionStates.CREDIT_ACTIVITY === 'ERROR') $('credit-state').textContent = 'Источник сообщил об ошибке кредитных мероприятий. Переданные записи могут быть неактуальны.';
        if (directionStates.CLIENT_ACTIVITY === 'ERROR') $('business').prepend(element('p','Источник сообщил об ошибке данных о деятельности.','lm-error'));
        $('request-id').textContent = data.requestId ? `ID запроса: ${data.requestId}` : '';
        const missing = [data.leasingPayments,data.creditActivities,data.clientActivity].some(item => item == null);
        const failed = data.integration?.status === 'ERROR' || Object.values(directionStates).includes('ERROR');
        $('state').textContent = failed ? 'Ответ получен с ошибками источников. Проверьте состояние обмена.'
            : missing || data.integration?.status === 'PARTIAL' ? 'Ответ получен частично. Отсутствующие данные отмечены в блоках.'
            : 'Ответ Integra получен. Состояние обмена указано ниже.';
    }
    async function refresh() {
        const clientId = $('client-id').value.trim();
        if (!clientId) { $('client-id').reportValidity(); return; }
        const current = ++version;
        monitoringController?.abort(); monitoringController = new AbortController();
        clearData('Загрузка данных…'); busy(true);
        $('state').classList.remove('lm-error'); $('state').textContent = 'Выполняется запрос в Integra…';
        $('exchange').textContent = 'Выполняется агрегированный запрос';
        try {
            const data = await request(root.dataset.monitoringUrl, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clientId})},monitoringController);
            if (current !== version) return;
            if (!data.client || data.client.clientId !== clientId) throw new Error('В ответе отсутствует выбранный клиент.');
            render(data);
        } catch (error) {
            if (current !== version || error.name === 'AbortError') return;
            clearData('Данные не получены из-за ошибки запроса.');
            $('state').textContent = error.message; $('state').classList.add('lm-error');
            $('exchange').textContent = 'Ошибка запроса. Для повторной попытки нажмите «Обновить данные из АБС».';
        } finally { if (current === version) busy(false); }
    }
    $('client-form').addEventListener('submit', event => { event.preventDefault(); refresh(); });
    $('search').addEventListener('input', () => {
        searchVersion++; searchController?.abort(); $('search-results').replaceChildren();
        $('search-button').disabled = false; $('search-state').textContent = 'Введите запрос и нажмите «Найти клиента».';
    });
    $('search-form').addEventListener('submit', async event => {
        event.preventDefault(); const q = $('search').value.trim(); if (!q) return;
        const current = ++searchVersion; searchController?.abort(); searchController = new AbortController();
        $('search-button').disabled = true; $('search-results').replaceChildren(); $('search-state').textContent = 'Поиск клиентов…';
        try {
            const clients = await request(`${root.dataset.searchUrl}?q=${encodeURIComponent(q)}`,{},searchController);
            if (current !== searchVersion) return;
            if (!Array.isArray(clients) || clients.some(c => !c?.clientId || !c.name)) throw new Error('Некорректный ответ справочника клиентов.');
            $('search-state').textContent = clients.length ? `Найдено: ${clients.length}. Выберите клиента.` : 'Клиенты не найдены';
            clients.forEach(client => {
                const li = element('li'), button = element('button',`${client.name} · ${client.clientId}${client.inn ? ` · ИНН ${client.inn}` : ''}`);
                button.type = 'button'; button.addEventListener('click', () => { $('client-id').value = client.clientId; invalidate(); refresh(); });
                li.append(button); $('search-results').append(li);
            });
        } catch (error) {
            if (current === searchVersion && error.name !== 'AbortError') $('search-state').textContent = error.message;
        } finally { if (current === searchVersion) $('search-button').disabled = false; }
    });
    $('contract-close').addEventListener('click', () => $('contract-dialog').close());
    $('contract-dialog').addEventListener('click', event => {
        if (event.target !== $('contract-dialog')) return;
        const rect = event.target.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.target.close();
    });
    async function employee() {
        try {
            const profile = await request(root.dataset.employeeUrl);
            if (!profile.fullName || !profile.position) throw new Error();
            const target = $('employee'); target.replaceChildren();
            target.append(element('b',text(profile.initials),'lm-avatar'),element('strong',profile.fullName),element('span',profile.position),
                element('span',`Уведомления: ${text(profile.notifications)}`,'lm-notifications'));
            if (profile.demo) target.append(element('span','Демонстрационный профиль сотрудника','lm-note'));
        } catch (_) {
            $('employee').replaceChildren(element('span','Профиль сотрудника недоступен'));
            const retry = element('button','Повторить','lm-secondary'); retry.type = 'button'; retry.addEventListener('click',employee); $('employee').append(retry);
        }
    }
    renderSummary(null, null);
    employee();
})();
