/*
  The MIT License

  Copyright (c) 2017-2019 EclipseSource Munich
  https://github.com/eclipsesource/jsonforms

  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to deal
  in the Software without restriction, including without limitation the rights
  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:

  The above copyright notice and this permission notice shall be included in
  all copies or substantial portions of the Software.

  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
  THE SOFTWARE.
*/
import range from 'lodash/range';
import React, { useState, useCallback, useEffect } from 'react';
import {
  ArrayLayoutProps,
  ArrayTranslations,
  composePaths,
  computeLabel,
  createDefaultValue,
} from '@jsonforms/core';
import map from 'lodash/map';
import { ArrayLayoutToolbar } from './ArrayToolbar';
import ExpandPanelRenderer from './ExpandPanelRenderer';
import merge from 'lodash/merge';
import { DeleteDialog } from '../complex/DeleteDialog';

const MaterialArrayLayoutComponent = (
  props: ArrayLayoutProps & { translations: ArrayTranslations }
) => {
  const [expanded, setExpanded] = useState<string | boolean>(false);
  const [pendingDelete, setPendingDelete] = useState<{
    index: number;
    path: string;
    size: number;
  }>();
  const innerCreateDefaultValue = useCallback(
    () => createDefaultValue(props.schema, props.rootSchema),
    [props.schema]
  );
  const handleChange = useCallback(
    (panel: string) => (_event: any, expandedPanel: boolean) => {
      setExpanded(expandedPanel ? panel : false);
    },
    []
  );
  const isExpanded = (index: number) =>
    expanded === composePaths(props.path, `${index}`);

  const {
    enabled,
    data,
    path,
    schema,
    uischema,
    errors,
    addItem,
    removeItems,
    renderers,
    cells,
    label,
    required,
    rootSchema,
    config,
    uischemas,
    description,
    disableAdd,
    disableRemove,
    translations,
  } = props;
  const appliedUiSchemaOptions = merge({}, config, props.uischema.options);
  const doDisableAdd = disableAdd || appliedUiSchemaOptions.disableAdd;
  const doDisableRemove = disableRemove || appliedUiSchemaOptions.disableRemove;
  const showConfirmationDialog =
    appliedUiSchemaOptions.showConfirmationDialog === true;
  const requestDelete = useCallback(
    (index: number) => setPendingDelete({ index, path, size: data }),
    [path, data]
  );
  const cancelDelete = useCallback(() => setPendingDelete(undefined), []);
  const canConfirm =
    pendingDelete !== undefined &&
    enabled &&
    !doDisableRemove &&
    showConfirmationDialog &&
    pendingDelete.path === path &&
    pendingDelete.size === data;
  useEffect(() => {
    if (pendingDelete && !canConfirm) {
      cancelDelete();
    }
  }, [pendingDelete, canConfirm, cancelDelete]);
  const confirmDelete = useCallback(() => {
    if (canConfirm) {
      removeItems(path, [pendingDelete.index])();
    }
    cancelDelete();
  }, [canConfirm, removeItems, path, pendingDelete, cancelDelete]);

  return (
    <div>
      <ArrayLayoutToolbar
        translations={translations}
        label={computeLabel(
          label,
          required,
          appliedUiSchemaOptions.hideRequiredAsterisk
        )}
        description={description}
        errors={errors}
        path={path}
        enabled={enabled}
        addItem={addItem}
        createDefault={innerCreateDefaultValue}
        disableAdd={doDisableAdd}
      />
      <div>
        {data > 0 ? (
          map(range(data), (index) => {
            return (
              <ExpandPanelRenderer
                enabled={enabled}
                index={index}
                expanded={isExpanded(index)}
                schema={schema}
                path={path}
                handleExpansion={handleChange}
                uischema={uischema}
                renderers={renderers}
                cells={cells}
                key={index}
                rootSchema={rootSchema}
                enableMoveUp={index != 0}
                enableMoveDown={index < data - 1}
                config={config}
                childLabelProp={appliedUiSchemaOptions.elementLabelProp}
                uischemas={uischemas}
                translations={translations}
                disableRemove={doDisableRemove}
                requestDelete={
                  showConfirmationDialog ? requestDelete : undefined
                }
              />
            );
          })
        ) : (
          <p>{translations.noDataMessage}</p>
        )}
      </div>
      {canConfirm && (
        <DeleteDialog
          open
          onClose={cancelDelete}
          onCancel={cancelDelete}
          onConfirm={confirmDelete}
          title={translations.deleteDialogTitle}
          message={translations.deleteDialogMessage}
          acceptText={translations.deleteDialogAccept}
          declineText={translations.deleteDialogDecline}
        />
      )}
    </div>
  );
};

export const MaterialArrayLayout = React.memo(MaterialArrayLayoutComponent);
