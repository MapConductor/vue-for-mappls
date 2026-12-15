import { useObservedMapViewState } from '@mapconductor/js-sdk-vue/internal';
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
 * `reactive()` (a deep proxy would wrap the map controller it holds).
 * `state.cameraPosition`, `state.mapDesignType` and `state.uiSettings` are
 * reactive reads all the same: a template that reads one follows the map.
 */
export function useMapplsViewState(params: MapplsViewStateParams = {}): MapplsViewStateInterface {
  return useObservedMapViewState(new MapplsViewState(params));
}
