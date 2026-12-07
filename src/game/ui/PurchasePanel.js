import { formatCoins } from '../economy/pricing.js';

const SECTIONS = ['Plots', 'Pickers', 'Upgrades'];

export class PurchasePanel
{
    constructor (parent, getItems)
    {
        this.getItems = getItems;
        this.section = SECTIONS[0];
        this.rows = new Map();
        this.available = false;
        this.root = document.createElement('div');
        this.root.className = 'farm-hud';
        this.root.innerHTML = `
            <header class="farm-header">
                <div class="farm-title"><span>The Skin Lovers</span><h1>Farm</h1></div>
                <button class="coin-counter" type="button" aria-haspopup="dialog" disabled>
                    <span class="coin-symbol" aria-hidden="true">✦</span>
                    <strong>0</strong>
                </button>
                <p class="farm-goal"></p>
            </header>
            <p class="farm-status" role="status" hidden></p>
            <aside class="farm-toast" hidden>
                <div role="status"><strong></strong><p></p></div>
                <button type="button" aria-label="Dismiss message">×</button>
            </aside>
            <dialog class="purchase-dialog" aria-labelledby="purchase-title">
                <div class="purchase-heading">
                    <div><h2 id="purchase-title">Farm supply</h2><p></p></div>
                    <button class="panel-close" type="button" aria-label="Close purchases" autofocus>×</button>
                </div>
                <nav class="purchase-sections" aria-label="Purchase categories"></nav>
                <ul class="purchase-list"></ul>
            </dialog>
        `;
        parent.append(this.root);

        this.coin = this.root.querySelector('.coin-counter');
        this.balance = this.coin.querySelector('strong');
        this.goal = this.root.querySelector('.farm-goal');
        this.status = this.root.querySelector('.farm-status');
        this.toast = this.root.querySelector('.farm-toast');
        this.dialog = this.root.querySelector('dialog');
        this.panelBalance = this.dialog.querySelector('.purchase-heading p');
        this.list = this.dialog.querySelector('.purchase-list');
        this.tabs = SECTIONS.map((section) =>
        {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = section;
            button.addEventListener('click', () =>
            {
                this.section = section;
                this.list.scrollTop = 0;
                this.refresh();
            });
            this.dialog.querySelector('nav').append(button);
            return button;
        });

        this.coin.addEventListener('click', () => this.open());
        this.dialog.querySelector('.panel-close').addEventListener('click', () => this.close());
        this.dialog.addEventListener('click', (event) =>
        {
            if (event.target !== this.dialog) return;
            const {left, right, top, bottom} = this.dialog.getBoundingClientRect();
            if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom)
                this.close();
        });
        this.toast.querySelector('button').addEventListener('click', () => { this.toast.hidden = true; });
    }

    get isOpen () { return this.dialog.open; }

    setAvailable (available)
    {
        this.available = available;
        this.coin.disabled = !available;
        if (!available) this.close();
    }

    setFarm (coins, goal)
    {
        const amount = formatCoins(coins);
        const exact = coins.toLocaleString('en-US');
        const unit = coins === 1n ? 'coin' : 'coins';
        this.balance.textContent = amount;
        this.coin.setAttribute('aria-label', `${exact} ${unit}. Open farm purchases`);
        this.panelBalance.textContent = `${amount} ${unit} available`;
        this.panelBalance.title = `${exact} ${unit} available`;
        this.goal.textContent = goal;
        this.goal.hidden = !goal;
        this.refresh();
    }

    setStatus (message)
    {
        this.status.textContent = message;
        this.status.hidden = !message;
    }

    showToast (title, description)
    {
        this.toast.querySelector('strong').textContent = title;
        this.toast.querySelector('p').textContent = description;
        this.toast.hidden = false;
    }

    open ()
    {
        if (!this.available || this.isOpen) return;
        this.dialog.showModal();
        this.refresh();
    }

    close () { if (this.isOpen) this.dialog.close(); }

    refresh ()
    {
        if (!this.isOpen) return;
        this.tabs.forEach((button, index) =>
            button.setAttribute('aria-pressed', String(this.section === SECTIONS[index])));

        const items = this.getItems(this.section);
        const currentIds = new Set(items.map(item => item.id));
        for (const [id, row] of this.rows)
        {
            if (currentIds.has(id)) continue;
            row.element.remove();
            this.rows.delete(id);
        }

        items.forEach((item, index) =>
        {
            let row = this.rows.get(item.id);
            if (!row)
            {
                const element = document.createElement('li');
                element.innerHTML = `
                    <div class="purchase-copy">
                        <span class="purchase-icon"></span>
                        <div><strong></strong><small></small></div>
                    </div>
                    <button type="button"></button>
                `;
                row = {
                    element,
                    icon: element.querySelector('.purchase-icon'),
                    name: element.querySelector('strong'),
                    detail: element.querySelector('small'),
                    button: element.querySelector('button')
                };
                row.icon.setAttribute('aria-hidden', 'true');
                this.rows.set(item.id, row);
            }

            if (this.list.children[index] !== row.element)
                this.list.insertBefore(row.element, this.list.children[index] ?? null);

            row.icon.textContent = item.icon;
            row.name.textContent = item.label;
            row.detail.textContent = item.detail;
            row.detail.hidden = !item.detail;
            row.button.textContent = item.maxed ? 'Max' : `${formatCoins(item.price)} ✦`;
            row.button.disabled = !item.enabled;
            const exact = item.price.toLocaleString('en-US');
            row.button.setAttribute('aria-label', item.maxed ? `${item.label} at maximum level` :
                `Buy ${item.label} for ${exact} coins`);
            row.button.title = item.maxed ? '' : `${exact} coins`;
            row.button.onclick = item.action;
        });
    }

    destroy ()
    {
        this.close();
        this.root.remove();
    }
}
