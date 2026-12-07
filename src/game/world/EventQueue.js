export class EventQueue
{
    constructor (compare)
    {
        this.compare = compare;
        this.items = [];
    }

    get size () { return this.items.length; }

    peek () { return this.items[0]; }

    push (item)
    {
        const items = this.items;
        let index = items.length;
        items.push(item);

        while (index > 0)
        {
            const parent = Math.floor((index - 1) / 2);
            if (this.compare(item, items[parent]) >= 0) break;
            items[index] = items[parent];
            index = parent;
        }
        items[index] = item;
    }

    pop ()
    {
        const items = this.items;
        const first = items[0];
        const last = items.pop();
        if (!items.length) return first;

        let index = 0;
        while (index * 2 + 1 < items.length)
        {
            let child = index * 2 + 1;
            const right = child + 1;
            if (right < items.length && this.compare(items[right], items[child]) < 0) child = right;
            if (this.compare(last, items[child]) <= 0) break;
            items[index] = items[child];
            index = child;
        }
        items[index] = last;
        return first;
    }
}
