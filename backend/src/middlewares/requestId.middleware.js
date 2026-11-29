import { randomUUID } from "node:crypto";

const requestIdMiddleware = (req, res, next) => {
  const incoming = req.headers["x-request-id"];
  req.id =
    typeof incoming === "string" && incoming.length > 0
      ? incoming
      : randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
};

export default requestIdMiddleware;
