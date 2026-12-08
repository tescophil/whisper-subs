// WhisperSubs -- item page integration
// Admins get "Generate Subtitles" in a title's ⋮ menu; non-admins get "Request Subtitles" when the admin
// has enabled user requests (issue #112). While WhisperSubs is working on the title being viewed, the
// page shows a "Subtitles requested" note beside its buttons. When the work ends the note goes, and if
// a new subtitle appeared the page reloads so Jellyfin's own subtitle menu lists it.
// Loaded via script injection into Jellyfin's index.html. This script is served anonymously and is
// trusted for NOTHING: every check (who you are, what you can see, quota) is enforced server-side; the
// UI here only decides what to show. Every server string reaches the page through textContent.
(function () {
    'use strict';

    var isAdmin = null;
    var caps = null;          // { enabled, autoApprove } from Requests/Capabilities (non-admins only)
    var pendingItemId = null;
    var menuObserver = null;

    var POLL_MS = 15000;          // how often the note checks whether the work is done
    var SUBS_WAIT_MS = 90000;     // after the work ends, how long to wait for Jellyfin to list the new file

    function checkAdmin() {
        if (isAdmin !== null) return Promise.resolve(isAdmin);
        return ApiClient.getCurrentUser().then(function (user) {
            isAdmin = user && user.Policy && user.Policy.IsAdministrator;
            return isAdmin;
        }).catch(function () { return false; });
    }

    function getCapabilities() {
        if (caps !== null) return Promise.resolve(caps);
        try {
            var url = ApiClient.getUrl('Plugins/WhisperSubs/Requests/Capabilities');
            return ApiClient.ajax({ type: 'GET', url: url, dataType: 'json' }).then(function (resp) {
                caps = typeof resp === 'string' ? JSON.parse(resp) : resp;
                return caps;
            }).catch(function () { caps = { enabled: false }; return caps; });
        } catch (e) {
            caps = { enabled: false };
            return Promise.resolve(caps);
        }
    }

    // 'admin' → Generate Subtitles, 'user' → Request Subtitles, 'none' → nothing to show.
    function resolveMode() {
        return checkAdmin().then(function (admin) {
            if (admin) return { mode: 'admin' };
            return getCapabilities().then(function (c) {
                return { mode: (c && c.enabled) ? 'user' : 'none' };
            });
        }).catch(function () { return { mode: 'none' }; });
    }

    function showToast(message) {
        try { require(['toast'], function (toast) { toast(message); }); }
        catch (e) { console.log('[WhisperSubs] ' + message); }
    }

    function closeDialog(el) {
        var dialog = el.closest('dialog');
        if (dialog && dialog.close) {
            dialog.close();
            return;
        }
        var sheet = el.closest('.actionSheet');
        if (sheet) {
            var cancel = sheet.querySelector('.btnCloseActionSheet');
            if (cancel) cancel.click();
        }
    }

    function parse(resp) { return typeof resp === 'string' ? JSON.parse(resp) : resp; }

    function generateSubtitles(itemId) {
        var url = ApiClient.getUrl('Plugins/WhisperSubs/Items/' + itemId + '/GenerateAll', { language: 'auto' });
        return ApiClient.ajax({ type: 'POST', url: url, dataType: 'json' });
    }

    function requestSubtitles(itemId) {
        var url = ApiClient.getUrl('Plugins/WhisperSubs/Items/' + itemId + '/Request', { language: 'auto' });
        return ApiClient.ajax({ type: 'POST', url: url, dataType: 'json' });
    }

    function getQueueState(itemId) {
        var url = ApiClient.getUrl('Plugins/WhisperSubs/Items/' + itemId + '/QueueState');
        return ApiClient.ajax({ type: 'GET', url: url, dataType: 'json' }).then(parse);
    }

    function getItemRequestStatus(itemId) {
        var url = ApiClient.getUrl('Plugins/WhisperSubs/Items/' + itemId + '/RequestStatus');
        return ApiClient.ajax({ type: 'GET', url: url, dataType: 'json' }).then(parse);
    }

    function userRequestErrorText(xhr) {
        var status = xhr && xhr.status;
        if (status === 429) return 'You have reached your subtitle request limit. Try again later.';
        if (status === 503) return 'The subtitle queue is full. Try again later.';
        return 'Could not request subtitles';
    }

    function runAction(mode, itemId) {
        if (mode === 'admin') {
            return generateSubtitles(itemId).then(function (response) {
                var data = parse(response) || {};
                var queued = data.queued != null ? data.queued : 1;
                var have = data.alreadyHave || 0, busy = data.skipped || 0;
                if ((data.count || 1) > 1) {
                    var extra = [];
                    if (have) extra.push(have + ' already have subtitles');
                    if (busy) extra.push(busy + ' already requested');
                    showToast((queued ? 'Subtitles requested for ' + queued + ' title(s)' : 'Nothing new to request')
                        + (extra.length ? ' (' + extra.join(', ') + ')' : ''));
                } else {
                    showToast(queued > 0 ? 'Subtitles requested' : 'Subtitles were already requested');
                }
                if (itemId === pageItemId()) watchItem(itemId, mode, true);
            }).catch(function () {
                showToast('Could not request subtitles');
            });
        }
        return requestSubtitles(itemId).then(function (response) {
            var data = parse(response) || {};
            showToast(data.state === 'Pending' ? 'Subtitles requested. Waiting for approval.' : 'Subtitles requested');
            if (itemId === pageItemId()) watchItem(itemId, mode, true);
        }).catch(function (xhr) {
            showToast(userRequestErrorText(xhr));
        });
    }

    // ── ⋮ menu entry ──

    // Whether WhisperSubs already has this title in hand (queued, being made, or a request awaiting
    // approval). Resolves to the note text, or null; rejects when the server can't be asked.
    function inHandText(itemId, mode) {
        var check = mode === 'admin'
            ? getQueueState(itemId).then(function (st) {
                var active = (st.queued || 0) + (st.running || 0);
                if (!active) return null;
                return st.items > 1 ? 'Subtitles requested (' + active + ' to do)' : 'Subtitles requested';
            })
            : getItemRequestStatus(itemId).then(function (st) {
                if (!st || !st.state) return null;
                if (st.state === 'Pending') return 'Subtitles requested (waiting for approval)';
                if (st.state === 'Queued') return 'Subtitles requested';
                return null;
            });
        return check;
    }

    // Why the ⋮ entry can't be used for this title, or null when it can. A season or a show always can:
    // it queues the episodes not yet in hand, and skips the rest. A single title can't while it is queued
    // or being made, or once it has subtitles.
    function menuBusyText(itemId, mode) {
        if (mode !== 'admin') return inHandText(itemId, mode);
        return getQueueState(itemId).then(function (st) {
            if (!st) return null;
            // A season or show: greyed only when every title in it has subtitles, or is waiting for them.
            if (st.container) return st.hasSubtitles ? 'All have subtitles' : (st.allRequested ? 'Subtitles requested' : null);
            if ((st.queued || 0) + (st.running || 0)) return 'Subtitles requested';
            if (st.hasSubtitles) return 'Already has subtitles';
            return null;
        });
    }

    function createMenuItem(itemId, mode, busyText) {
        var label = busyText || (mode === 'admin' ? 'Generate Subtitles' : 'Request Subtitles');

        // Match Jellyfin's exact action sheet button structure.
        var btn = document.createElement('button');
        btn.setAttribute('is', 'emby-button');
        btn.type = 'button';
        btn.className = 'listItem listItem-button actionSheetMenuItem btnWhisperSubs';
        btn.setAttribute('data-id', 'whispersubs');

        btn.innerHTML =
            '<span class="actionsheetMenuItemIcon listItemIcon listItemIcon-transparent material-icons subtitles" aria-hidden="true"></span>' +
            '<div class="listItemBody actionsheetListItemBody">' +
                '<div class="listItemBodyText actionSheetItemText"></div>' +
            '</div>';
        // Label via textContent (never innerHTML) so the injected payload stays static/safe.
        btn.querySelector('.actionSheetItemText').textContent = label;

        if (busyText) {
            // Already in hand: shown greyed out so it is clear why it can't be pressed again.
            btn.disabled = true;
            btn.setAttribute('aria-disabled', 'true');
            btn.style.opacity = '0.45';
            btn.style.pointerEvents = 'none';
            return btn;
        }

        btn.addEventListener('click', function () {
            closeDialog(btn);
            runAction(mode, itemId);
        });

        return btn;
    }

    // Only titles with a soundtrack to transcribe (and folders of them) get the entry: not live TV channels, guide
    // programmes, people, genres, playlists and the like.
    var SUPPORTED_TYPES = ['Movie', 'Episode', 'Video', 'MusicVideo', 'Series', 'Season', 'BoxSet', 'Folder', 'CollectionFolder', 'Audio', 'MusicAlbum'];
    var typeCache = {};
    function isSupportedItem(itemId) {
        if (typeCache[itemId] !== undefined) return Promise.resolve(typeCache[itemId]);
        return ApiClient.getItem(ApiClient.getCurrentUserId(), itemId).then(function (item) {
            var ok = !!item && SUPPORTED_TYPES.indexOf(item.Type) !== -1;
            typeCache[itemId] = ok;
            return ok;
        }).catch(function () { return true; });
    }

    function injectIntoActionSheet(sheet) {
        if (!pendingItemId) return;
        if (sheet.querySelector('.btnWhisperSubs')) return;
        var itemId = pendingItemId;

        Promise.all([resolveMode(), isSupportedItem(itemId)]).then(function (r) {
            var info = r[0];
            if (info.mode === 'none' || !r[1]) return null;
            // A failed check leaves the entry usable: the server refuses a true duplicate anyway.
            return menuBusyText(itemId, info.mode).catch(function () { return null; })
                .then(function (busy) { return { mode: info.mode, busy: busy }; });
        }).then(function (info) {
            if (!info) return;
            if (sheet.querySelector('.btnWhisperSubs')) return; // re-check after async to avoid a double-inject

            var scroller = sheet.querySelector('.actionSheetScroller') || sheet;
            var cancelDiv = scroller.querySelector('.buttons');
            var menuItem = createMenuItem(itemId, info.mode, info.busy);

            if (cancelDiv) {
                scroller.insertBefore(menuItem, cancelDiv);
            } else {
                scroller.appendChild(menuItem);
            }
        });
    }

    function watchForActionSheet() {
        if (menuObserver) menuObserver.disconnect();

        menuObserver = new MutationObserver(function (mutations) {
            for (var i = 0; i < mutations.length; i++) {
                var added = mutations[i].addedNodes;
                for (var j = 0; j < added.length; j++) {
                    var node = added[j];
                    if (node.nodeType !== 1) continue;

                    var sheet = null;
                    if (node.classList && node.classList.contains('actionSheet')) {
                        sheet = node;
                    } else if (node.querySelector) {
                        sheet = node.querySelector('.actionSheet');
                    }

                    if (sheet) {
                        menuObserver.disconnect();
                        menuObserver = null;
                        injectIntoActionSheet(sheet);
                        return;
                    }
                }
            }
        });

        menuObserver.observe(document.body, { childList: true, subtree: true });

        setTimeout(function () {
            if (menuObserver) {
                menuObserver.disconnect();
                menuObserver = null;
            }
        }, 3000);
    }

    // Capture clicks on three-dot menu triggers everywhere
    document.addEventListener('click', function (e) {
        try {
            if (!e.target || e.target.nodeType !== 1) return;
            var trigger = e.target.closest('.btnMoreCommands, [data-action="menu"]');
            if (!trigger) return;

            var card = trigger.closest('[data-id]');
            if (card) {
                pendingItemId = card.getAttribute('data-id');
            } else {
                pendingItemId = pageItemId();
            }

            if (pendingItemId) {
                watchForActionSheet();
            }
        } catch (err) {
            return;
        }
    }, true); // capture phase to run before Jellyfin's handler

    // ── "Subtitles requested" note on the item page ──

    // watch = { itemId, mode, text, seen, timer, baseSubs, finishing, idleSince }
    // One watch at a time, for the title on screen. An idle watch (nothing in progress) stays so the DOM
    // observer doesn't ask the server again on every repaint; it is re-checked after a minute.
    var watch = null;

    function pageItemId() {
        var m = (window.location.hash || '').match(/[?&]id=([^&]+)/);
        return m ? decodeURIComponent(m[1]) : null;
    }

    // The button row of the item page on screen. While Jellyfin animates from one page to the next both are
    // in the document and neither is hidden yet; the new one is added after the old, so the last one wins.
    function detailRow() {
        var rows = document.querySelectorAll('.mainDetailButtons, .detailButtons, .itemActionsBottom, .detailButtonsContainer');
        for (var i = rows.length - 1; i >= 0; i--) {
            var r = rows[i];
            if (r.closest('.hide')) continue;
            if (r.getClientRects().length === 0) continue; // not laid out: on a page that isn't shown
            return r;
        }
        return null;
    }

    function renderNote() {
        var row = detailRow();
        // A note left on a page that is no longer the one on screen goes.
        var all = document.querySelectorAll('.whisperSubsNote');
        for (var i = 0; i < all.length; i++) if (!row || all[i].parentNode !== row) all[i].remove();
        if (!row) return;
        var note = row.querySelector('.whisperSubsNote');
        var show = watch && watch.text && pageItemId() === watch.itemId;
        if (!show) {
            if (note) note.remove();
            return;
        }
        if (!note) {
            note = document.createElement('div');
            note.className = 'whisperSubsNote';
            note.setAttribute('role', 'status');
            note.style.cssText = 'display:inline-flex;align-items:center;gap:0.45em;margin:0 0.8em;opacity:0.85;font-size:0.95em;white-space:nowrap;';
            note.innerHTML = '<span class="material-icons subtitles" aria-hidden="true" style="font-size:1.3em;"></span><span class="whisperSubsNoteText"></span>';
            row.appendChild(note);
        }
        var t = note.querySelector('.whisperSubsNoteText');
        if (t.textContent !== watch.text) t.textContent = watch.text; // only on change: this runs from a DOM observer
    }

    function subtitleCount(itemId) {
        return ApiClient.getItem(ApiClient.getCurrentUserId(), itemId).then(function (item) {
            var streams = (item && item.MediaStreams) || [];
            var n = 0;
            for (var i = 0; i < streams.length; i++) if (streams[i].Type === 'Subtitle') n++;
            return { count: n, leaf: !!(item && !item.IsFolder) };
        }).catch(function () { return { count: -1, leaf: false }; });
    }

    function stopWatch() {
        if (watch && watch.timer) clearTimeout(watch.timer);
        watch = null;
        renderNote();
    }

    // Starts (or restarts) watching an item. `justRequested` shows the note at once, before the first poll.
    function watchItem(itemId, mode, justRequested) {
        if (watch && watch.itemId === itemId && !justRequested && !watch.idleSince) return;
        if (watch && watch.timer) clearTimeout(watch.timer);
        watch = { itemId: itemId, mode: mode, text: justRequested ? 'Subtitles requested' : null, seen: !!justRequested, timer: null, baseSubs: null, finishing: false, idleSince: 0 };
        var w = watch;
        subtitleCount(itemId).then(function (s) { if (w === watch) w.baseSubs = s; });
        renderNote();
        poll(w, justRequested ? 3000 : 0);
    }

    function poll(w, delay) {
        w.timer = setTimeout(function () {
            if (w !== watch) return;
            inHandText(w.itemId, w.mode).then(function (text) {
                if (w !== watch) return;
                if (text) {
                    w.seen = true;
                    w.text = text;
                    renderNote();
                    poll(w, POLL_MS);
                } else if (w.seen) {
                    finish(w);
                } else {
                    w.text = null; // nothing in progress for this title
                    w.idleSince = Date.now();
                    renderNote();
                }
            }).catch(function () {
                if (w === watch) poll(w, POLL_MS * 2);
            });
        }, delay);
    }

    function idle(w) {
        if (w.timer) clearTimeout(w.timer);
        w.timer = null; w.text = null; w.seen = false; w.finishing = false; w.idleSince = Date.now();
        renderNote();
    }

    // The work ended. Wait for Jellyfin to list the new subtitle, then reload so its menu shows it.
    function finish(w) {
        if (w.finishing) return;
        w.finishing = true;
        w.text = 'Subtitles nearly ready…';
        renderNote();
        var started = Date.now();
        function check() {
            if (w !== watch) return;
            subtitleCount(w.itemId).then(function (s) {
                if (w !== watch) return;
                var base = w.baseSubs && w.baseSubs.count >= 0 ? w.baseSubs.count : -1;
                var leaf = s.leaf;
                if (leaf && base >= 0 && s.count > base) {
                    idle(w);
                    showToast('Subtitles ready');
                    if (pageItemId() === w.itemId) setTimeout(function () { window.location.reload(); }, 800);
                    return;
                }
                if (!leaf || base < 0 || Date.now() - started > SUBS_WAIT_MS) {
                    idle(w);
                    if (leaf && base >= 0) showToast('Subtitles finished, but no new subtitle appeared. The WhisperSubs log has the details.');
                    return;
                }
                w.timer = setTimeout(check, 5000);
            });
        }
        check();
    }

    // Jellyfin rebuilds the detail DOM on each SPA navigation: keep the note attached and start
    // watching whatever title is on screen (one check; the note only appears if work is in progress).
    // Throttled, not debounced: Jellyfin's pages change the DOM almost constantly (images, clocks), and a
    // debounce that every change restarts may never run.
    var detailTimer = null;
    function onPageChange() {
        if (detailTimer) return;
        detailTimer = setTimeout(function () {
            detailTimer = null;
            var id = pageItemId();
            if (!id || !detailRow()) {
                if (watch && !id) stopWatch();
                return;
            }
            var stale = watch && watch.itemId === id && watch.idleSince && Date.now() - watch.idleSince > 60000;
            if (!watch || watch.itemId !== id || stale) {
                resolveMode().then(function (info) {
                    if (info.mode === 'none' || pageItemId() !== id) return;
                    if (!watch || watch.itemId !== id || (watch.idleSince && Date.now() - watch.idleSince > 60000)) watchItem(id, info.mode, false);
                });
            } else {
                renderNote();
            }
        }, 200);
    }
    // A safety net: once a second while on an item's page, make sure the note is on the row on screen.
    setInterval(function () {
        if ((window.location.hash || '').indexOf('id=') !== -1 || watch) onPageChange();
    }, 1000);
    window.addEventListener('hashchange', onPageChange);
    window.addEventListener('popstate', onPageChange);
    new MutationObserver(function () {
        // Cheap early exit on pages that are not an item's page.
        if ((window.location.hash || '').indexOf('id=') === -1 && !watch) return;
        onPageChange();
    // class too: Jellyfin swaps pages by toggling "hide", which adds and removes no nodes.
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    onPageChange();

    console.log('[WhisperSubs] client script loaded');
    resolveMode().then(function (info) {
        if (info.mode === 'admin') {
            console.log('[WhisperSubs] administrator: "Generate Subtitles" in the ⋮ menu');
        } else if (info.mode === 'user') {
            console.log('[WhisperSubs] user requests enabled: "Request Subtitles" in the ⋮ menu');
        } else {
            console.log('[WhisperSubs] no WhisperSubs entry: you are not an administrator and user requests are disabled by the admin');
        }
    });
})();
