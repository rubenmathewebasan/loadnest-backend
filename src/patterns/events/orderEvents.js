const { EventEmitter } = require('events');
// Observer subject; the module cache makes it a single shared instance.
module.exports = new EventEmitter();
