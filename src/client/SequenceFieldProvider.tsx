import React from 'react';
import { SchemaComponentOptions } from '@nocobase/client';
import { RuleConfigForm } from './sequence';

export const SequenceFieldProvider = ({ children }: { children?: React.ReactNode }) => {
  return (
    <SchemaComponentOptions components={{ RuleConfigForm }}>
      {children}
    </SchemaComponentOptions>
  );
};
