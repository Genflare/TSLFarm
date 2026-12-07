import {HOME_WAREHOUSE, newDraft, parseDraft, plotKey, validateDraft} from './model.mjs';

const $ = id => document.getElementById(id);
const DRAFT_KEY = 'tslfarm-expansion-draft-v1';
const canvas = $('map');
const ctx = canvas.getContext('2d');
const colInput = $('plot-col');
const rowInput = $('plot-row');
const locationName = $('location-name');
let draft = loadDraft();
let activeId = draft.locations[0]?.id;
let view;

function loadDraft ()
{
    try
    {
        const saved = localStorage.getItem(DRAFT_KEY);
        if (saved) return parseDraft(saved);
    }
    catch (error)
    {
        report(error.message, true);
    }
    return newDraft();
}

function report (message, error = false)
{
    const status = $('draft-status');
    status.textContent = message;
    status.classList.toggle('error', error);
}

function current ()
{
    return draft.locations.find(location => location.id === activeId);
}

function replaceLocation (location)
{
    return draft.locations.map(item => item.id === activeId ? location : item);
}

function change (locations, selected, message)
{
    try { draft = validateDraft({version: draft.version, locations}); }
    catch (error) { report(error.message, true); return false; }

    activeId = selected;
    try
    {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        report(message);
    }
    catch
    {
        report(`${message} Export the draft to keep it after closing this page.`);
    }
    render();
    return true;
}

function render ()
{
    const list = $('location-list');
    list.replaceChildren(...draft.locations.map(location =>
    {
        const li = document.createElement('li');
        const button = document.createElement('button');
        const name = document.createElement('strong');
        const details = document.createElement('small');
        button.type = 'button';
        button.setAttribute('aria-pressed', String(activeId === location.id));
        name.textContent = location.name;
        details.textContent = `${location.id} · ${countPlots(location.plots.length)}`;
        button.append(name, details);
        button.addEventListener('click', () =>
        {
            activeId = location.id;
            colInput.value = '';
            rowInput.value = '';
            render();
            $('location-title').focus();
        });
        li.append(button);
        return li;
    }));

    const location = current();
    $('editor').hidden = !location;
    $('empty-state').hidden = Boolean(location);
    if (!location) return;

    $('location-title').textContent = location.name;
    $('location-id').textContent = location.id;
    locationName.value = location.name;
    $('plot-count').textContent = countPlots(location.plots.length);
    $('plot-list').replaceChildren(...location.plots.map(plot =>
    {
        const li = document.createElement('li');
        const text = document.createElement('span');
        const remove = document.createElement('button');
        text.textContent = `(${plot.col}, ${plot.row})`;
        remove.textContent = 'Remove';
        remove.type = 'button';
        remove.setAttribute('aria-label', `Remove plot at column ${plot.col}, row ${plot.row}`);
        remove.addEventListener('click', () =>
        {
            const plots = location.plots.filter(item => item !== plot);
            change(replaceLocation({...location, plots}), activeId, `Removed plot ${text.textContent}.`);
            colInput.focus();
        });
        li.append(text, remove);
        return li;
    }));
    drawMap(location);
}

function countPlots (count)
{
    return `${count} ${count === 1 ? 'plot' : 'plots'}`;
}

function coordinates ()
{
    const col = colInput.valueAsNumber;
    const row = rowInput.valueAsNumber;
    return Number.isSafeInteger(col) && Number.isSafeInteger(row) ? {col, row} : null;
}

function fitMap (cells)
{
    const xValues = cells.map(({col, row}) => col - row);
    const yValues = cells.map(({col, row}) => (col + row) / 2);
    let minX = -4;
    let minY = -2;
    let maxX = 4;
    let maxY = 2;
    for (let i = 0; i < cells.length; i++)
    {
        minX = Math.min(minX, xValues[i] - 2);
        maxX = Math.max(maxX, xValues[i] + 2);
        minY = Math.min(minY, yValues[i] - 1);
        maxY = Math.max(maxY, yValues[i] + 1);
    }

    const scale = Math.min((canvas.width - 26) / (maxX - minX),
        (canvas.height - 26) / (maxY - minY), 40);
    return {
        scale,
        left: canvas.width / 2 - (minX + maxX) * scale / 2,
        top: canvas.height / 2 - (minY + maxY) * scale / 2
    };
}

function diamond (col, row, fill, stroke)
{
    const {scale, left, top} = view;
    const x = left + (col - row) * scale;
    const y = top + (col + row) * scale / 2;
    ctx.beginPath();
    ctx.moveTo(x, y - scale / 2);
    ctx.lineTo(x + scale, y);
    ctx.lineTo(x, y + scale / 2);
    ctx.lineTo(x - scale, y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.strokeStyle = stroke;
    ctx.stroke();
}

function drawMap (location)
{
    if (!location) return;
    const warehouse = location.id === 'home' ? HOME_WAREHOUSE.map(([col, row]) => ({col, row})) : [];
    const preview = coordinates();
    const cells = [...warehouse, ...location.plots];
    if (preview) cells.push(preview);
    view = fitMap(cells);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 1;
    const guides = new Set();
    const origins = [{col: 0, row: 0}, ...cells];
    for (const {col, row} of origins)
    {
        for (let c = -2; c <= 2; c++)
        {
            for (let r = -2; r <= 2; r++)
            {
                const guideCol = col + c;
                const guideRow = row + r;
                const key = plotKey(guideCol, guideRow);
                if (guides.has(key)) continue;
                guides.add(key);
                if (view.scale >= 4) diamond(guideCol, guideRow, null, '#c0cabc');
            }
        }
    }
    for (const {col, row} of warehouse) diamond(col, row, '#e6cc9a', '#936827');
    for (const {col, row} of location.plots) diamond(col, row, '#a7ca9c', '#3e633b');
    if (preview)
    {
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 3]);
        diamond(preview.col, preview.row, '#d7edcb', '#27551f');
        ctx.setLineDash([]);
    }
}

$('location-form').addEventListener('submit', event =>
{
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const id = fields.get('id').trim();
    const name = fields.get('name').trim();
    if (change([...draft.locations, {id, name, plots: []}], id, `Created ${name}.`))
    {
        event.currentTarget.reset();
        $('add-location').open = false;
        locationName.focus();
    }
});

$('rename-form').addEventListener('submit', event =>
{
    event.preventDefault();
    const name = locationName.value.trim();
    change(replaceLocation({...current(), name}), activeId, `Saved the name ${name}.`);
});

$('remove-location').addEventListener('click', () =>
{
    const location = current();
    if (!confirm(`Delete “${location.name}” and its ${countPlots(location.plots.length)} from this draft?`)) return;
    const locations = draft.locations.filter(item => item.id !== activeId);
    change(locations, locations[0]?.id, `Deleted ${location.name}.`);
    $('add-location').querySelector('summary').focus();
});

$('plot-form').addEventListener('submit', event =>
{
    event.preventDefault();
    const location = current();
    const plot = coordinates();
    if (!plot) { report('Enter whole numbers for column and row.', true); return; }

    if (change(replaceLocation({...location, plots: [...location.plots, plot]}),
        activeId, `Added plot (${plot.col}, ${plot.row}).`))
    {
        event.currentTarget.reset();
        drawMap(current());
        colInput.focus();
    }
});

for (const input of [colInput, rowInput])
    input.addEventListener('input', () => drawMap(current()));

canvas.addEventListener('click', event =>
{
    if (!view) return;
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * canvas.width / bounds.width - view.left;
    const y = (event.clientY - bounds.top) * canvas.height / bounds.height - view.top;
    colInput.value = Math.round((y + x / 2) / view.scale);
    rowInput.value = Math.round((y - x / 2) / view.scale);
    drawMap(current());
});

$('open-draft').addEventListener('click', () => $('draft-file').click());
$('draft-file').addEventListener('change', async event =>
{
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;

    try
    {
        const loaded = parseDraft(await file.text());
        change(loaded.locations, loaded.locations[0]?.id, `Opened ${file.name}.`);
    }
    catch (error) { report(error.message, true); }
    finally { input.value = ''; }
});

$('export-draft').addEventListener('click', () =>
{
    const content = JSON.stringify(validateDraft(draft), null, 2);
    const url = URL.createObjectURL(new Blob([`${content}\n`], {type: 'application/json'}));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'tslfarm-expansion-draft.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    report('Exported the location draft.');
});

render();
