import {
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  toRaw,
  type PropType,
} from 'vue';
import {
  MapViewScope,
  MarkerAnimationLayer,
  MapAttributionOverlay,
  InfoBubbleOverlay,
  createMapContextValue,
  mapViewBaseProps,
  provideMapContext,
  provideMapServiceRegistry,
  provideMapViewScope,
  type DefaultSlot,
  type InfoBubbleEntry,
  type MapViewBaseProps,
  type SdkComponent,
} from '@mapconductor/js-sdk-vue';
import {
  useMapViewStyle,
  useCameraRestriction,
  useMapUISettings,
  usePolylineTilingOptions,
  useCircleTilingOptions,
  useMarkerRenderingSupport,
} from '@mapconductor/js-sdk-vue/internal';
import {
  OverlayCollector,
  MarkerTilingOptions,
  PolylineTilingOptions,
  CircleTilingOptions,
  type GeoRectBounds,
  type MapCameraPosition,
  type GeoPoint,
  type MarkerAnimationOverlayEntry,
  type MapViewControllerInterface,
  mapViewStateInternal,
  markerIconExtentPx,
} from '@mapconductor/js-sdk-core';
import {
  MapplsProvider,
  type MapplsConfig,
  type MapplsViewController,
  type MapplsViewStateInterface,
} from '@mapconductor/js-for-mappls';

/**
 * Props of `<MapplsMapView>` / `<MapplsMapView2D>`. Same names and meaning as
 * react-for-mappls' `MapplsMapViewProps`, except that `class` and `style`
 * (attributes) go on the outer element instead of `className` /
 * `containerStyle`, and the children are the default slot.
 */
export interface MapplsMapViewProps extends MapViewBaseProps<MapplsViewStateInterface> {
  maxZoom?: number;
  minZoom?: number;
  /** Restricts panning/zooming so the viewport cannot leave this rectangle. */
  restrictBounds?: GeoRectBounds;
  onError?: (error: Error) => void;
  markerTilingOptions?: MarkerTilingOptions;
  /**
   * When to draw polylines as raster tiles ({@link PolylineTilingOptions.Default} if omitted).
   * Read when the map is created; a later value applies from the next time the polylines are
   * handed to the map.
   */
  polylineTilingOptions?: PolylineTilingOptions;
  /**
   * When to draw circles as raster tiles ({@link CircleTilingOptions.Default} if omitted).
   * Read when the map is created; a later value applies from the next time the circles are
   * handed to the map.
   */
  circleTilingOptions?: CircleTilingOptions;
}

const fill = { width: '100%', height: '100%' } as const;
const overlayLayer = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  overflow: 'hidden',
} as const;

/**
 * Port of react-for-mappls' `InternalMapplsMapView`. The map and its
 * controller come from js-for-mappls; this file only wires them to Vue: the
 * same steps in the same order as the React view, with effects as watchers
 * and the context as provide/inject.
 *
 * Mappls Map API3 loads MapLibre GL JS (and its CSS) itself from
 * api.mappls.com, so no separate stylesheet import is required.
 */
function defineMapplsMapView(name: string) {
  return defineComponent({
    name,
    props: {
      ...mapViewBaseProps<MapplsViewStateInterface>(),
      maxZoom: Number,
      minZoom: Number,
      restrictBounds: Object as PropType<GeoRectBounds>,
      onError: Function as PropType<(error: Error) => void>,
      markerTilingOptions: Object as PropType<MarkerTilingOptions>,
      polylineTilingOptions: Object as PropType<PolylineTilingOptions>,
      circleTilingOptions: Object as PropType<CircleTilingOptions>,
    },
    setup(props, { slots }) {
      // The view owns its state for its lifetime. The React view re-creates
      // the map when `state.apiKey` changes; that field is readonly, so
      // creating the map once on mount is the same thing.
      const state = toRaw(props.state);

      const container = ref<HTMLDivElement | null>(null);
      const provider = new MapplsProvider();
      const scope = new MapViewScope();
      const controller = shallowRef<MapViewControllerInterface | null>(null);
      const typedController = shallowRef<MapplsViewController | null>(null);
      const bubbleEntries = shallowRef<InfoBubbleEntry[]>([]);
      const animationEntries = shallowRef<MarkerAnimationOverlayEntry[]>([]);
      const cameraTick = shallowRef(0);
      const bridgeUnsubs: (() => void)[] = [];

      const context = createMapContextValue({ controller: null, isReady: false, isLoaded: false, state });
      provideMapContext(context);
      provideMapViewScope(scope);
      provideMapServiceRegistry(state.serviceRegistry);

      // 地図の見た目。何が起きるかはこのバックエンドが宣言した能力で決まる。
      useMapViewStyle(state, controller, () => props.mapStyle, () => props.onStyleDiagnostics);

      onMounted(() => {
        if (!container.value) return;

        const config: MapplsConfig = {
          container: container.value,
          apiKey: state.apiKey,
          styleName: state.mapDesignType.styleName,
          maxZoom: props.maxZoom,
          minZoom: props.minZoom,
          restrictBounds: props.restrictBounds,
          initCameraPosition: state.cameraPosition,
          markerTilingOptions: props.markerTilingOptions,
          polylineTilingOptions: props.polylineTilingOptions,
          circleTilingOptions: props.circleTilingOptions,
        };

        provider
          .initialize(config)
          .then((ctrl) => {
            const typed = ctrl as MapplsViewController;
            mapViewStateInternal(state).setController(ctrl);
            // A design change redraws what the camera overlays read from the design
            // (its attribution), as a camera change does.
            mapViewStateInternal(state).setMapDesignTypeChangeListener(() => { cameraTick.value++; });
            mapViewStateInternal(state).setCameraPositionChangeListener(() => {
              cameraTick.value++;
            });
            controller.value = ctrl;
            context.controller = ctrl;
            typedController.value = typed;

            ctrl.setCameraMoveStartListener((camera: MapCameraPosition) => {
              mapViewStateInternal(state).updateCameraPosition(camera);
              props.onCameraMoveStart?.(camera);
            });
            ctrl.setCameraMoveListener((camera: MapCameraPosition) => {
              mapViewStateInternal(state).updateCameraPosition(camera);
              props.onCameraMove?.(camera);
              cameraTick.value++;
            });
            ctrl.setCameraMoveEndListener((camera: MapCameraPosition) => {
              mapViewStateInternal(state).updateCameraPosition(camera);
              props.onCameraMoveEnd?.(camera);
              cameraTick.value++;
            });
            ctrl.setMapClickListener((point: GeoPoint) => props.onMapClick?.(point));
            ctrl.setMapLongClickListener((point: GeoPoint) => props.onMapLongClick?.(point));
            ctrl.setMapInitializedListener(() => {
              // 地図が出来た時点の実カメラ（visibleRegion 込み）を state へ流し込む。
              // これで `mapViewState.cameraPosition` が最初から権威ある値になり、
              // 拡張モジュールが `cameraPosition.visibleRegion.bounds` を初回から読める。
              const initial = typedController.value?.getCameraPosition() ?? null;
              if (initial) mapViewStateInternal(state).updateCameraPosition(initial);
              context.isLoaded = true;
              props.onMapLoaded?.(state);
            });

            const registry = scope.buildRegistry();
            for (const overlay of registry.getAll()) {
              bridgeUnsubs.push(overlay.subscribe((data) => {
                overlay.render(data, ctrl).catch(console.error);
              }));
            }

            // InfoBubble entries. Mirrors the bubbles.forEach block in Android's MapViewBase.kt.
            bridgeUnsubs.push(scope.bubbleCollector.subscribe((map) => {
              bubbleEntries.value = Array.from(map.values());
            }));

            // Route Drop/Bounce animations to the screen-space overlay instead of
            // interpolating geo coordinates. Mirrors Android's
            // setMarkerAnimationOverlayHost wiring in MapViewBase.kt.
            typed.setMarkerAnimationOverlayHost(scope.markerAnimationStore.start);
            bridgeUnsubs.push(() => typedController.value?.setMarkerAnimationOverlayHost(null));
            bridgeUnsubs.push(scope.markerAnimationStore.subscribe((entries) => {
              animationEntries.value = entries;
            }));

            // Per-state updates go to the targeted update*() instead of a full
            // re-render. Mirrors Android's MapViewBase.kt DisposableEffect(controller).
            const c = ctrl as unknown as Record<string, (s: never) => unknown>;
            const setupUpdateHandler = <S extends { id: string }>(
              collector: OverlayCollector<S>,
              hasMethod: string,
              updateMethod: string,
              onUpdated?: () => void,
            ) => {
              collector.setUpdateHandler((overlayState) => {
                if ((c[hasMethod] as (s: S) => boolean)?.(overlayState)) {
                  void (c[updateMethod] as (s: S) => Promise<void>)?.(overlayState);
                  onUpdated?.();
                }
              });
              bridgeUnsubs.push(() => collector.setUpdateHandler(null));
            };

            // Marker position changes during a drag also need to re-project any
            // open InfoBubble anchored to that marker.
            setupUpdateHandler(scope.markerCollector, 'hasMarker', 'updateMarker', () => { cameraTick.value++; });
            setupUpdateHandler(scope.circleCollector, 'hasCircle', 'updateCircle');
            setupUpdateHandler(scope.polylineCollector, 'hasPolyline', 'updatePolyline');
            setupUpdateHandler(scope.polygonCollector, 'hasPolygon', 'updatePolygon');
            setupUpdateHandler(scope.groundImageCollector, 'hasGroundImage', 'updateGroundImage');
            setupUpdateHandler(scope.rasterLayerCollector, 'hasRasterLayer', 'updateRasterLayer');

            context.isReady = true;
          })
          .catch((error) => {
            // Intentional cleanup by destroy() before load (the view went away
            // while the map was loading).
            if (MapplsProvider.isDestroyedBeforeLoad(error)) return;
            console.error('Failed to initialize Mappls:', error);
            props.onError?.(error);
          });
      });

      onBeforeUnmount(() => {
        mapViewStateInternal(state).setMapDesignTypeChangeListener(null);
        mapViewStateInternal(state).setCameraPositionChangeListener(null);
        mapViewStateInternal(state).setController(null);
        typedController.value = null;
        bridgeUnsubs.forEach((unsub) => unsub());
        bridgeUnsubs.length = 0;
        provider.destroy();
        // Design changes are applied live via the controller (see the state's
        // `mapDesignType` setter), so they must not recreate the map.
      });

      useMapUISettings(state, controller);
      usePolylineTilingOptions(controller, () => props.polylineTilingOptions);
      useCircleTilingOptions(controller, () => props.circleTilingOptions);
      // マップ生成時 config だけでなく、prop の変化にも追随させる（android-sdk 相当）。
      useCameraRestriction(controller, () => ({
        cameraRestriction: props.cameraRestriction,
        restrictBounds: props.restrictBounds,
        minZoom: props.minZoom,
        maxZoom: props.maxZoom,
      }));

      // マーカー描画 capability をこのマップのサービスレジストリへ登録する。
      useMarkerRenderingSupport(state, scope, controller);

      // Everything that moves with the camera, in a component of its own, so a
      // camera tick re-renders only this part and leaves the app's slot alone.
      const CameraOverlays = defineComponent({
        name: 'MapplsCameraOverlays',
        setup() {
          return () => {
            void cameraTick.value;
            const typed = typedController.value;
            return [
              h(MapAttributionOverlay, {
                scope,
                camera: state.cameraPosition,
                designAttributionRules: state.mapDesignType.attributionRules,
              }),
              animationEntries.value.length > 0 && typed
                ? h(MarkerAnimationLayer, {
                    entries: animationEntries.value,
                    resolveScreenOffset: (entry) => typed.holder.toScreenOffset(entry.state.position),
                  })
                : null,
              bubbleEntries.value.length > 0 && typed
                ? h('div', { style: overlayLayer }, bubbleEntries.value.map((entry) => {
                    const icon = entry.icon;
                    return h(
                      InfoBubbleOverlay,
                      {
                        key: entry.id,
                        positionOffset: typed.holder.toScreenOffset(entry.positionProvider()),
                        iconSize: markerIconExtentPx(icon),
                        iconOffset: icon ? icon.anchor : { x: 0.5, y: 0.5 },
                        infoAnchorOffset: icon ? icon.infoAnchor : { x: 0.5, y: 0.5 },
                        tailOffset: entry.tailOffset,
                        bubbleStyle: { pointerEvents: 'auto' },
                      },
                      { default: () => [entry.content()] },
                    );
                  }))
                : null,
            ];
          };
        },
      });

      return () =>
        h('div', { style: { position: 'relative', ...fill } }, [
          h('div', { ref: container, style: fill }),
          h(CameraOverlays),
          slots.default?.(),
        ]);
    },
  }) as unknown as SdkComponent<MapplsMapViewProps, DefaultSlot>;
}

// Mappls Map API3 renders a 2D (mercator) map; both entry points are 2D and are
// provided for API symmetry with the other providers.
export const MapplsMapView = defineMapplsMapView('MapplsMapView');

export const MapplsMapView2D = defineMapplsMapView('MapplsMapView2D');
