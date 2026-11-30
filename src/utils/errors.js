class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
const make = (status) => (code, message, details) => new AppError(status, code, message, details);
module.exports = {
  AppError,
  badRequest: make(400),
  unauthorized: make(401),
  forbidden: make(403),
  notFound: make(404),
  conflict: make(409),
  unprocessable: make(422),
  badGateway: make(502),
  unavailable: make(503),
};
