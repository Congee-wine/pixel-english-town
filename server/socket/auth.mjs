import jwt from 'jsonwebtoken';

export function authenticateSocket(jwtSecret) {
  return (socket, next) => {
    try {
      const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';
      if (!token) return next(new Error('未登录'));
      const payload = jwt.verify(token, jwtSecret);
      if (typeof payload === 'string' || typeof payload.sub !== 'string') return next(new Error('未登录'));
      socket.data.userId = payload.sub;
      return next();
    } catch {
      return next(new Error('登录状态无效或已过期'));
    }
  };
}
