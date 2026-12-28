# Guardian Indexer

This project was generated with [Angular CLI](https://github.com/angular/angular-cli). It uses Angular 21 and PrimeNG 21 and needs [Node.js v24.15+](https://nodejs.org/en/download).

## Installation

The interface uses `@indexer/interfaces` and `@indexer/common` from this repository. Build them first, in the root folder of the repository:

```shell
yarn install
yarn workspace @indexer/interfaces run build
yarn workspace @indexer/common run build
```

Then run `npm ci` in `indexer-frontend`.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The application will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `npx ng test --watch=false` to execute the unit tests with [Vitest](https://vitest.dev) in headless Chromium (Playwright). Install the browser once with `npx playwright install chromium`.

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.
