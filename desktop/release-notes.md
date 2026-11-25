milk crate 0.4.0
- Projects: open a project folder from the new Project panel, pick a script from its package.json (like npm run dev) and press Run. milk crate loads the local address it serves into every pane and shows its output.
- Save to project: writes your style edits into the project's own CSS, SCSS and component files. You review every change first, files that changed on disk are never overwritten, a copy of each original is kept, and Undo last save puts them back.
- Shadow DOM: the picker and style editor reach elements inside open shadow roots, show which component an element sits in, and apply edits inside the component in every pane. Saving writes them to the component's stylesheet, whether it's a CSS file, a style tag or an adopted stylesheet defined in its JavaScript.
