import type { ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants.js';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { ApiException } from '../common/api.exception.js';
import {
  ALLOW_RESTRICTED_KEY,
  AllowRestricted,
  CurrentUser,
  IS_PUBLIC_KEY,
  Public,
  ROLES_KEY,
  Roles,
  SKIP_ONBOARDING_KEY,
  SkipOnboarding,
} from './auth.decorators.js';
import type { RequestUser } from './request-user.js';

const reflector = new Reflector();

@Public()
@Roles('ADMIN')
class ClassLevel {
  plain(): void {
    return undefined;
  }

  @Roles('MODERATOR', 'ADMIN')
  overridden(): void {
    return undefined;
  }
}

@AllowRestricted()
class RestrictedLevel {
  plain(): void {
    return undefined;
  }
}

@SkipOnboarding()
class SkipOnboardingLevel {
  plain(): void {
    return undefined;
  }
}

class HandlerLevel {
  @SkipOnboarding()
  skip(): void {
    return undefined;
  }

  @AllowRestricted()
  restricted(): void {
    return undefined;
  }

  @Public()
  open(): void {
    return undefined;
  }

  @Roles('USER')
  users(): void {
    return undefined;
  }

  bare(): void {
    return undefined;
  }
}

/** A handler as Nest passes it to guards, looked up by name (no unbound method reference). */
function method<C extends object>(cls: new () => C, name: keyof C & string): () => void {
  const fn: unknown = Reflect.get(cls.prototype, name);
  if (typeof fn !== 'function') {
    throw new Error(`no method ${name}`);
  }
  return fn as () => void;
}

/** What the guards read: handler first, then the controller. */
function resolved(key: string, target: new () => object, handler: () => void): unknown {
  return reflector.getAllAndOverride<unknown, string>(key, [handler, target]);
}

describe('auth decorators (task 2.8)', () => {
  it('uses stable, distinct metadata keys', () => {
    expect(IS_PUBLIC_KEY).toBe('auth:isPublic');
    expect(ROLES_KEY).toBe('auth:roles');
    expect(ALLOW_RESTRICTED_KEY).toBe('auth:allowRestricted');
    expect(new Set([IS_PUBLIC_KEY, ROLES_KEY, ALLOW_RESTRICTED_KEY]).size).toBe(3);
  });

  it('@AllowRestricted() sets its own key on a handler or a class, nothing else', () => {
    expect(reflector.get<boolean>(ALLOW_RESTRICTED_KEY, method(HandlerLevel, 'restricted'))).toBe(
      true,
    );
    expect(
      reflector.get<unknown>(IS_PUBLIC_KEY, method(HandlerLevel, 'restricted')),
    ).toBeUndefined();
    expect(reflector.get<unknown>(ROLES_KEY, method(HandlerLevel, 'restricted'))).toBeUndefined();
    expect(resolved(ALLOW_RESTRICTED_KEY, RestrictedLevel, method(RestrictedLevel, 'plain'))).toBe(
      true,
    );
    expect(
      resolved(ALLOW_RESTRICTED_KEY, HandlerLevel, method(HandlerLevel, 'bare')),
    ).toBeUndefined();
  });

  it('@Public() on a class sets isPublic = true on the class only', () => {
    expect(reflector.get<boolean>(IS_PUBLIC_KEY, ClassLevel)).toBe(true);
    expect(reflector.get<unknown>(IS_PUBLIC_KEY, method(ClassLevel, 'plain'))).toBeUndefined();
    expect(resolved(IS_PUBLIC_KEY, ClassLevel, method(ClassLevel, 'plain'))).toBe(true);
  });

  it('@Public() on a handler sets isPublic = true on that handler only', () => {
    expect(reflector.get<boolean>(IS_PUBLIC_KEY, method(HandlerLevel, 'open'))).toBe(true);
    expect(reflector.get<unknown>(IS_PUBLIC_KEY, HandlerLevel)).toBeUndefined();
    expect(resolved(IS_PUBLIC_KEY, HandlerLevel, method(HandlerLevel, 'bare'))).toBeUndefined();
  });

  it('@Roles() stores the explicit list, in order, without implied roles', () => {
    expect(reflector.get<string[]>(ROLES_KEY, ClassLevel)).toEqual(['ADMIN']);
    expect(reflector.get<string[]>(ROLES_KEY, method(ClassLevel, 'overridden'))).toEqual([
      'MODERATOR',
      'ADMIN',
    ]);
    expect(reflector.get<string[]>(ROLES_KEY, method(HandlerLevel, 'users'))).toEqual(['USER']);
  });

  it("a handler's @Roles replaces its controller's", () => {
    expect(resolved(ROLES_KEY, ClassLevel, method(ClassLevel, 'overridden'))).toEqual([
      'MODERATOR',
      'ADMIN',
    ]);
    expect(resolved(ROLES_KEY, ClassLevel, method(ClassLevel, 'plain'))).toEqual(['ADMIN']);
  });

  it('leaves routes without decorators unmarked', () => {
    expect(resolved(ROLES_KEY, HandlerLevel, method(HandlerLevel, 'bare'))).toBeUndefined();
    expect(resolved(IS_PUBLIC_KEY, HandlerLevel, method(HandlerLevel, 'bare'))).toBeUndefined();
  });
});

describe('@SkipOnboarding() (task 2.11)', () => {
  it('uses its own stable metadata key', () => {
    expect(SKIP_ONBOARDING_KEY).toBe('auth:skipOnboarding');
    expect(
      new Set([IS_PUBLIC_KEY, ROLES_KEY, ALLOW_RESTRICTED_KEY, SKIP_ONBOARDING_KEY]).size,
    ).toBe(4);
  });

  it('sets only its own key on a handler', () => {
    const handler = method(HandlerLevel, 'skip');
    expect(reflector.get<boolean>(SKIP_ONBOARDING_KEY, handler)).toBe(true);
    expect(reflector.get<unknown>(IS_PUBLIC_KEY, handler)).toBeUndefined();
    expect(reflector.get<unknown>(ALLOW_RESTRICTED_KEY, handler)).toBeUndefined();
    expect(reflector.get<unknown>(ROLES_KEY, handler)).toBeUndefined();
  });

  it('applies on a class to its handlers', () => {
    expect(
      resolved(SKIP_ONBOARDING_KEY, SkipOnboardingLevel, method(SkipOnboardingLevel, 'plain')),
    ).toBe(true);
    expect(
      resolved(SKIP_ONBOARDING_KEY, HandlerLevel, method(HandlerLevel, 'bare')),
    ).toBeUndefined();
  });
});

type ParamFactory = (data: unknown, context: ExecutionContext) => unknown;

/** The factory behind a param decorator made with createParamDecorator. */
function paramFactory(decorator: () => ParameterDecorator): ParamFactory {
  class Probe {
    handler(@decorator() _value: unknown): void {
      return undefined;
    }
  }
  const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, Probe, 'handler') as Record<
    string,
    { factory: ParamFactory }
  >;
  const [entry] = Object.values(args);
  if (entry === undefined) {
    throw new Error('no route argument metadata');
  }
  return entry.factory;
}

function httpContext(req: object): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('@CurrentUser() (task 2.11)', () => {
  const factory = paramFactory(CurrentUser);

  it('returns the request user', () => {
    const user: RequestUser = {
      id: '019a0000-0000-7000-8000-000000000001',
      role: 'USER',
      status: 'ACTIVE',
      emailVerified: true,
      onboarded: false,
    };
    expect(factory(undefined, httpContext({ user }))).toBe(user);
  });

  it('answers 401 UNAUTHORIZED when there is no user (misuse on a public route)', () => {
    let error: unknown;
    try {
      factory(undefined, httpContext({}));
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ApiException);
    const apiError = error as ApiException;
    expect(apiError.getStatus()).toBe(401);
    expect(apiError.getResponse()).toEqual({
      code: 'UNAUTHORIZED',
      message: expect.any(String) as unknown,
    });
  });
});
