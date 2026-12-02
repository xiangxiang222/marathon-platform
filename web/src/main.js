import { createApp } from "vue";
import App from "./App.vue";
import router from "./router";
import "./styles.css";
import "./styles/consumer.css";

import "./styles/appearance.css";
import { startAppearance } from "./appearance";

startAppearance();
createApp(App).use(router).mount("#app");
