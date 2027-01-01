'use no memo';

import {
  getWidgetInfo,
  registerWidgetTaskHandler,
  requestWidgetUpdate,
  type WidgetTaskHandlerProps,
} from 'react-native-android-widget';
import { datosGuardados, pedirDatos } from './datos';
import { ACTUALIZAR, PartidosWidget } from './PartidosWidget';

const NOMBRE = 'Partidos';

async function atenderWidget({
  widgetInfo,
  widgetAction,
  clickAction,
  renderWidget,
}: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  if (widgetAction === 'WIDGET_CLICK' && clickAction !== ACTUALIZAR) return;

  const alto = widgetInfo.height;
  const guardados = await datosGuardados();
  if (widgetAction === 'WIDGET_RESIZED' && guardados) {
    renderWidget(<PartidosWidget datos={guardados} alto={alto} />);
    return;
  }

  if (widgetAction !== 'WIDGET_UPDATE') {
    renderWidget(<PartidosWidget datos={guardados} alto={alto} actualizando />);
  }
  try {
    renderWidget(<PartidosWidget datos={await pedirDatos()} alto={alto} />);
  } catch {
    renderWidget(<PartidosWidget datos={guardados} alto={alto} />);
  }
}

export function registrarWidget(): void {
  registerWidgetTaskHandler(atenderWidget);
}

export async function actualizarWidget(): Promise<void> {
  try {
    if ((await getWidgetInfo(NOMBRE)).length === 0) return;
    const datos = await pedirDatos();
    await requestWidgetUpdate({
      widgetName: NOMBRE,
      renderWidget: ({ height }) => <PartidosWidget datos={datos} alto={height} />,
    });
  } catch {
    return;
  }
}
