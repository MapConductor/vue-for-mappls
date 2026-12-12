# @mapconductor/vue-for-mappls

Mappls (MapmyIndia) provider for the MapConductor Vue SDK. The map logic is
`@mapconductor/js-for-mappls`; this package adds `<MapplsMapView>` / `<MapplsMapView2D>` and `useMapplsViewState()`.

```vue
<script setup lang="ts">
import { createGeoPoint, createMapCameraPosition } from '@mapconductor/js-sdk-core';
import { Marker } from '@mapconductor/js-sdk-vue';
import { MapplsDesign, MapplsMapView, useMapplsViewState } from '@mapconductor/vue-for-mappls';

const center = createGeoPoint({ latitude: 35.681, longitude: 139.767 });
const state = useMapplsViewState({
  apiKey: import.meta.env.VITE_MAPPLS_API_KEY,
  mapDesignType: MapplsDesign.Default,
  cameraPosition: createMapCameraPosition({ position: center, zoom: 12 }),
});
</script>

<template>
  <MapplsMapView :state="state" style="height: 400px" @map-loaded="() => console.log('ready')">
    <Marker :position="center" />
  </MapplsMapView>
</template>
```

Same props as react-for-mappls's `MapplsMapView`, except: `class` / `style`
go on the outer element (no `className` / `containerStyle`), callbacks can be
written as `@map-click`, `@camera-move-end`, ..., and the children are the
default slot. A full example is in `../examples/basic` (`?provider=mappls`).
