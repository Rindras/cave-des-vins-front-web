import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({ selector: 'cdv-root', imports: [RouterOutlet], template: `<router-outlet />` })
export class AppComponent {}
