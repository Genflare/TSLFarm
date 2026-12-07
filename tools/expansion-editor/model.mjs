export const DRAFT_VERSION = 1;
export const HOME_WAREHOUSE = Object.freeze([[0, 0], [1, 0], [0, 1], [1, 1]].map(Object.freeze));

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const plotKey = (col, row) => `${col},${row}`;

export function newDraft ()
{
    return {
        version: DRAFT_VERSION,
        locations: [{id: 'home', name: 'Home Farm', plots: [{col: -1, row: 1}]}]
    };
}

export function validateDraft (data)
{
    if (!data || typeof data !== 'object' || data.version !== DRAFT_VERSION || !Array.isArray(data.locations))
        throw new Error('Choose a version 1 farm expansion draft.');

    const ids = new Set();
    const locations = data.locations.map(location =>
    {
        if (!location || typeof location.id !== 'string' || !ID_PATTERN.test(location.id))
            throw new Error('Location IDs use lowercase letters, numbers and hyphens.');
        const {id} = location;
        if (ids.has(id)) throw new Error(`Location ID “${id}” is already in use.`);
        ids.add(id);

        const name = typeof location.name === 'string' ? location.name.trim() : '';
        if (!name) throw new Error(`Enter a name for “${id}”.`);
        if (!Array.isArray(location.plots)) throw new Error(`“${name}” needs a plot list.`);

        const cells = new Set();
        const plots = location.plots.map(plot =>
        {
            if (!plot || !Number.isSafeInteger(plot.col) || !Number.isSafeInteger(plot.row))
                throw new Error(`Plot coordinates in “${name}” must be whole numbers.`);
            const {col, row} = plot;
            const key = plotKey(col, row);
            if (cells.has(key)) throw new Error(`“${name}” already has a plot at (${col}, ${row}).`);
            if (id === 'home' && HOME_WAREHOUSE.some(([c, r]) => c === col && r === row))
                throw new Error(`(${col}, ${row}) is part of the Home Farm warehouse.`);
            cells.add(key);
            return {col, row};
        });
        return {id, name, plots};
    });
    return {version: DRAFT_VERSION, locations};
}

export function parseDraft (source)
{
    let data;
    try { data = JSON.parse(source); }
    catch { throw new Error('The draft file is not valid JSON.'); }
    return validateDraft(data);
}
