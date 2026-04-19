import { Component } from '@angular/core';
import { SerasaLivenessComponent } from './serasa-liveness/serasa-liveness.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [SerasaLivenessComponent],
  template: `<app-serasa-liveness />`,
})
export class App {}
