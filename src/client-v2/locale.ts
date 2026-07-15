import { tExpr as _tExpr, useFlowEngine } from '@nocobase/flow-engine';

export const NAMESPACE = 'field-sequence-pro';

export function useT() {
  const engine = useFlowEngine();
  return (str: string, options = {}) => engine.context.t(str, { ...options, ns: [NAMESPACE, 'client'] });
}

export function tExpr(key: string, options = {}) {
  return _tExpr(key, { ...options, ns: NAMESPACE });
}
