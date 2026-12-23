// ==================================================
// DESIGN PATTERN: OBSERVER  (Subject / Publisher)
// --------------------------------------------------
// Keeps a list of observers and tells every one of them when an event
// happens. The code that raises the event (the purchase routes) does not
// know who is listening - it only calls notify().
// ==================================================
class EventSubject {
  constructor() {
    this.observers = [];
  }

  subscribe(observer) {
    this.observers.push(observer);
  }

  unsubscribe(observer) {
    this.observers = this.observers.filter((item) => item !== observer);
  }

  // Each observer runs in turn. One failing observer must never break the
  // order flow or stop the other observers, so errors are caught here.
  async notify(event) {
    for (const observer of this.observers) {
      try {
        await observer.update(event);
      } catch (error) {
        console.error(`${observer.constructor.name} error:`, error.message);
      }
    }
  }
}

module.exports = EventSubject;
