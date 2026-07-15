import { Plugin } from '@nocobase/client';
import { SequenceFieldProvider } from './SequenceFieldProvider';
import { SequenceFieldInterface } from './sequence';
import { EditableItemModel, DisplayItemModel, FilterableItemModel } from '@nocobase/flow-engine';

export class PluginFieldSequenceProClient extends Plugin {
  async load() {
    this.app.use(SequenceFieldProvider);
    this.app.dataSourceManager.addFieldInterfaces([SequenceFieldInterface]);
    const calendarPlugin: any = this.app.pm.get('calendar');
    calendarPlugin?.registerTitleFieldInterface?.('sequence');
    EditableItemModel.bindModelToInterface('InputFieldModel', ['sequence'], { isDefault: true });
    DisplayItemModel.bindModelToInterface('DisplayTextFieldModel', ['sequence'], { isDefault: true });
    FilterableItemModel.bindModelToInterface('InputFieldModel', ['sequence'], { isDefault: true });
  }
}

export default PluginFieldSequenceProClient;
