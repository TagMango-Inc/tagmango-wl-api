import { createFactory } from 'hono/factory';
import { verify } from 'hono/jwt';
import {
  JwtTokenExpired,
  JwtTokenInvalid,
} from 'hono/utils/jwt/types';
import { ObjectId } from 'mongodb';

import Mongo from '../../src/database';
import { Response } from '../../src/utils/statuscode';
import { JWTPayloadType } from '../types';

const factory = createFactory();

const authenticationMiddleware = factory.createMiddleware(async (c, next) => {
  try {
    const authorizationHeader = c.req.header("authorization");
    if (!authorizationHeader) {
      return c.json({ message: "unauthorized access" }, Response.UNAUTHORIZED);
    }
    const token = authorizationHeader.split(" ")[1];
    const secret = process.env.JWT_SECRET as string;
    const payload: JWTPayloadType = await verify(token, secret);
    // refresh tokens are only good for POST /auth/refresh, never as bearer
    if (payload.type === "refresh") {
      return c.json({ message: "unauthorized access" }, Response.UNAUTHORIZED);
    }
    const user = await Mongo.user.findOne(
      {
        _id: new ObjectId(payload.id),
        "customhostDashboardAccess.isRestricted": { $ne: true },
      },
      { projection: { _id: 1, "customhostDashboardAccess.role": 1 } },
    );

    if (!user) {
      return c.json({ message: "unauthorized access" }, Response.UNAUTHORIZED);
    }
    c.set("jwtPayload", payload);
    c.set("userRole", user.customhostDashboardAccess?.role);
    await next();
  } catch (error) {
    if (error instanceof JwtTokenInvalid || error instanceof JwtTokenExpired) {
      return c.json({ message: "unauthorized access" }, Response.UNAUTHORIZED);
    }
    return c.json(
      { message: "Internal Server Error" },
      Response.INTERNAL_SERVER_ERROR,
    );
  }
});

export default authenticationMiddleware;
