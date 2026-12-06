#pragma once

// The Math functions and isNaN that generated programs (e.g. from Neopixel Blocks)
// rely on, with JavaScript semantics. A small alternative to registerMathFunctions
// (TinyJS_MathFunctions), which links all trig/hyperbolic functions and does not fit
// next to the firmware on 1.3 MB app partitions. Kept out of the vendored TinyJS
// sources, which scripts/tinyjs.sh overwrites. Call after registerFunctions.

#include <math.h>
#include <stdlib.h>
#include "TinyJS.h"

namespace tinyjs_extras
{
  inline bool toNumber(CScriptVar *v, double &out)
  {
    if (!v)
      return false;
    if (v->isInt())
    {
      out = v->getInt();
      return true;
    }
    if (v->isDouble())
    {
      out = v->getDouble();
      return true;
    }
    if (v->isString())
    {
      const std::string s = v->getString();
      if (s.empty())
      {
        out = 0;
        return true;
      }
      char *end = nullptr;
      out = strtod(s.c_str(), &end);
      return end && *end == '\0';
    }
    return false;
  }

  // Returns ints where the result is whole, so values stay usable as indices
  inline void returnNumber(CScriptVar *c, double v)
  {
    if (v == floor(v) && fabs(v) < 2147483647.0)
      c->getReturnVar()->setInt((int)v);
    else
      c->getReturnVar()->setDouble(v);
  }

  inline bool arg(CScriptVar *c, const char *name, double &out)
  {
    return toNumber(c->getParameter(name), out);
  }

  // Math.round like JavaScript: halves round up (2.5 -> 3, -2.5 -> -2)
  inline void mathRound(CScriptVar *c, void *)
  {
    double a;
    if (arg(c, "a", a))
      returnNumber(c, floor(a + 0.5));
  }
  inline void mathCeil(CScriptVar *c, void *)
  {
    double a;
    if (arg(c, "a", a))
      returnNumber(c, ceil(a));
  }
  inline void mathFloor(CScriptVar *c, void *)
  {
    double a;
    if (arg(c, "a", a))
      returnNumber(c, floor(a));
  }
  inline void mathAbs(CScriptVar *c, void *)
  {
    double a;
    if (arg(c, "a", a))
      returnNumber(c, fabs(a));
  }
  inline void mathSqrt(CScriptVar *c, void *)
  {
    double a;
    if (arg(c, "a", a))
      returnNumber(c, sqrt(a));
  }
  inline void mathPow(CScriptVar *c, void *)
  {
    double a, b;
    if (arg(c, "a", a) && arg(c, "b", b))
      returnNumber(c, pow(a, b));
  }
  inline void mathMin(CScriptVar *c, void *)
  {
    double a, b;
    if (arg(c, "a", a) && arg(c, "b", b))
      returnNumber(c, a < b ? a : b);
  }
  inline void mathMax(CScriptVar *c, void *)
  {
    double a, b;
    if (arg(c, "a", a) && arg(c, "b", b))
      returnNumber(c, a > b ? a : b);
  }

  inline void isNaN(CScriptVar *c, void *)
  {
    double a;
    c->getReturnVar()->setInt(!toNumber(c->getParameter("a"), a) || a != a);
  }
}

// addNative appends and lookups return the first match, so remove an existing
// native before replacing it.
inline void replaceTinyJsNative(CTinyJS *tinyJS, const char *object, const char *name,
                                const char *desc, JSCallback fn)
{
  CScriptVarLink *obj = tinyJS->root->findChild(object);
  if (obj)
  {
    CScriptVarLink *existing;
    while ((existing = obj->var->findChild(name)) != nullptr)
      obj->var->removeLink(existing);
  }
  tinyJS->addNative(desc, fn, 0);
}

inline void registerTinyJsExtras(CTinyJS *tinyJS)
{
  using namespace tinyjs_extras;
  replaceTinyJsNative(tinyJS, "Math", "round", "function Math.round(a)", mathRound);
  replaceTinyJsNative(tinyJS, "Math", "ceil", "function Math.ceil(a)", mathCeil);
  replaceTinyJsNative(tinyJS, "Math", "floor", "function Math.floor(a)", mathFloor);
  replaceTinyJsNative(tinyJS, "Math", "abs", "function Math.abs(a)", mathAbs);
  replaceTinyJsNative(tinyJS, "Math", "sqrt", "function Math.sqrt(a)", mathSqrt);
  replaceTinyJsNative(tinyJS, "Math", "pow", "function Math.pow(a,b)", mathPow);
  replaceTinyJsNative(tinyJS, "Math", "min", "function Math.min(a,b)", mathMin);
  replaceTinyJsNative(tinyJS, "Math", "max", "function Math.max(a,b)", mathMax);
  tinyJS->addNative("function isNaN(a)", isNaN, 0);
}
