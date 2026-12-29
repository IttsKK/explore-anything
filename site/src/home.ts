import "@explore/kit-core/theme.css";
import "./site.css";
import { mount } from "svelte";
import Home from "./Home.svelte";

mount(Home, { target: document.getElementById("app")! });
