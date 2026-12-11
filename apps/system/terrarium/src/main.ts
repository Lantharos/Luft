import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import Popout from './Popout.svelte';

const machine = new URLSearchParams(location.search).get('machine');

if (machine) mount(Popout, { target: document.body, props: { id: machine } });
else mount(App, { target: document.body });
