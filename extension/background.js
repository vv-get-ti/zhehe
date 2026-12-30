// Use a fresh entry URL for the transition from 1.4.2. Unpacked Chrome can
// retain the old worker code even after it starts reporting the new manifest.
importScripts('worker.js');
// A replacement worker can start without receiving the first install event.
syncAutoSites();
