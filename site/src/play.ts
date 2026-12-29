import "@explore/kit-core/theme.css";
import "./site.css";
import { mount } from "svelte";
import Play from "./Play.svelte";

mount(Play, { target: document.getElementById("app")! });
