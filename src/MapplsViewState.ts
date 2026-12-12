import {
  MapplsViewState,
  type MapplsViewStateInterface,
  type MapplsViewStateParams,
} from '@mapconductor/js-for-mappls';

/**
 * Creates the view state for a `<MapplsMapView>`. The Vue counterpart of
 * react-for-mappls's `useMapplsViewState`: call it once in `setup()`.
 *
 * The state is a plain object on purpose. Keep it out of `ref()` /
 * `reactive()` (a deep proxy would wrap the map controller it holds); to
 * follow the camera, use `@camera-move-end` or read `state.cameraPosition`
 * in a handler.
 */
export function useMapplsViewState(params: MapplsViewStateParams = {}): MapplsViewStateInterface {
  return new MapplsViewState(params);
}
