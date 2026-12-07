const UPDATE_CHECK_MS = 5 * 60 * 1000;
const FIRST_CONTROL_WAIT_MS = 2500;
const OFFLINE_REPLY_WAIT_MS = 15000;

function waitAtMost (promise, duration, fallback)
{
    let timeout;
    return Promise.race([promise, new Promise(resolve => { timeout = setTimeout(() => resolve(fallback), duration); })])
        .finally(() => clearTimeout(timeout));
}

export async function installReleaseUpdates (parent)
{
    if (!import.meta.env.PROD || !parent || !globalThis.isSecureContext || !('serviceWorker' in navigator)) return;

    const serviceWorker = navigator.serviceWorker;
    const workerUrl = new URL('sw.js', document.baseURI);
    const scope = new URL('./', workerUrl);
    const farmController = () => serviceWorker.controller?.scriptURL === workerUrl.href ? serviceWorker.controller : null;
    let lastController = farmController();
    const firstVisit = !lastController;
    let hideTimer;
    let updateRequested = false;
    let releaseOffered = false;
    let resolveControl;
    const controlReady = new Promise(resolve => { resolveControl = resolve; });

    const notice = document.createElement('aside');
    notice.className = 'farm-release-status';
    notice.hidden = true;
    const message = document.createElement('span');
    message.setAttribute('role', 'status');
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'farm-release-update';
    notice.append(message, action);
    parent.append(notice);

    function announce (text, label, onAction)
    {
        clearTimeout(hideTimer);
        message.textContent = text;
        action.hidden = !onAction;
        action.textContent = label ?? '';
        action.disabled = false;
        action.onclick = onAction ?? null;
        notice.hidden = false;

        if (!onAction) hideTimer = setTimeout(() => { notice.hidden = true; }, 6500);
    }

    function checkpoint ()
    {
        window.dispatchEvent(new Event('tslfarm:before-update'));
    }

    function reload ()
    {
        checkpoint();
        window.location.reload();
    }

    serviceWorker.addEventListener('controllerchange', () =>
    {
        const controller = farmController();
        if (!controller) return;
        resolveControl(controller);
        if (updateRequested) reload();
        else if (lastController && lastController !== controller)
        {
            releaseOffered = true;
            announce('Farm update is ready', 'Reload', reload);
        }
        lastController = controller;
    });

    async function register ()
    {
        const related = await serviceWorker.getRegistration(scope);
        const registration = related?.scope === scope.href ? related :
            await serviceWorker.register(workerUrl, {scope: scope.href, updateViaCache: 'none'});

        function offerUpdate ()
        {
            if (!registration.waiting || !farmController() || updateRequested) return;
            releaseOffered = true;
            announce('Farm update is ready', 'Update game', () =>
            {
                const pending = registration.waiting;
                if (!pending) return reload();
                updateRequested = true;
                action.disabled = true;
                message.textContent = 'Updating the farm…';
                pending.postMessage('tslfarm:activate-release');
            });
        }

        function checkInstallation ()
        {
            const worker = registration.installing;
            worker?.addEventListener('statechange', offerUpdate);
            offerUpdate();
        }

        registration.addEventListener('updatefound', checkInstallation);
        checkInstallation();

        // An existing release can stage a patch without making play depend on a connection.
        let lastCheck = -Infinity;
        function checkForUpdate (force = false)
        {
            const now = Date.now();
            if (document.hidden || !navigator.onLine || !farmController() ||
                (!force && now - lastCheck < UPDATE_CHECK_MS)) return;
            lastCheck = now;
            registration.update().catch(() => {});
        }

        checkForUpdate();
        window.addEventListener('online', () => checkForUpdate(true));
        document.addEventListener('visibilitychange', () => checkForUpdate());
        setInterval(checkForUpdate, UPDATE_CHECK_MS);
        return registration;
    }

    const registration = register().catch(() =>
    {
        if (!farmController()) announce('Offline setup is unavailable. Try again on your next visit.');
        return null;
    });
    // A small bootstrap can take control before the heavy game import. If it
    // cannot, allow online play without asking a late worker to redownload it.
    if (firstVisit)
    {
        await waitAtMost(Promise.race([controlReady, registration.then(result => result ? controlReady : null)]),
            FIRST_CONTROL_WAIT_MS, null);
    }

    const launchController = farmController();
    return {
        async prepareOffline ()
        {
            if (!launchController || farmController() !== launchController || !navigator.onLine) return;
            const channel = new MessageChannel();
            const reply = new Promise(resolve => { channel.port1.onmessage = event => resolve(event.data); });
            try
            {
                launchController.postMessage('tslfarm:prepare-offline', [channel.port2]);
                const ready = await waitAtMost(reply, OFFLINE_REPLY_WAIT_MS, false);
                if (firstVisit && !releaseOffered && farmController() === launchController)
                    announce(ready ? 'Ready for offline play' : 'Offline setup is unavailable. Try again on your next visit.');
            }
            finally { channel.port1.close(); }
        }
    };
}
