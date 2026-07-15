import { Application, Plugin } from '@nocobase/client-v2';
import { SequenceFieldInterface } from './interface';
import { DisplayItemModel, EditableItemModel, FilterableItemModel } from '@nocobase/flow-engine';

export class PluginFieldSequenceProClientV2 extends Plugin<any, Application> {
  async load() {
    this.app.addFieldInterfaces([SequenceFieldInterface]);

    const calendarPlugin: any = this.app.pm.get('calendar');
    calendarPlugin?.registerTitleFieldInterface?.('sequence');

    EditableItemModel.bindModelToInterface('InputFieldModel', ['sequence'], { isDefault: true });
    DisplayItemModel.bindModelToInterface('DisplayTextFieldModel', ['sequence'], { isDefault: true });
    FilterableItemModel.bindModelToInterface('InputFieldModel', ['sequence'], { isDefault: true });
  }
}

export default PluginFieldSequenceProClientV2;
