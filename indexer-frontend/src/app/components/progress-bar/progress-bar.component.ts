import { CommonModule } from '@angular/common';
import {
    Component,
    ElementRef,
    Input,
    ViewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';

@Component({
    selector: 'app-progress-bar',
    standalone: true,
    imports: [CommonModule, TranslocoModule],
    templateUrl: './progress-bar.component.html',
    styleUrl: './progress-bar.component.scss',
})
export class ProgressBarComponent {
    @ViewChild('counter') counter!: ElementRef<HTMLElement>;
    @Input() title!: string;
    @Input() progressText!: string;
    @Input() loading!: boolean;
    
    constructor(private router: Router, public translocoService: TranslocoService) {}

    ngOnChanges() {
    }
}
