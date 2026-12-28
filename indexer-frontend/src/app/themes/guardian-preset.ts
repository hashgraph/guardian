import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

export const GuardianPreset = definePreset(Aura, {
    semantic: {
        primary: {
            50: '{blue.50}',
            100: '{blue.100}',
            200: '{blue.200}',
            300: '{blue.300}',
            400: '{blue.400}',
            500: '{blue.500}',
            600: '{blue.600}',
            700: '{blue.700}',
            800: '{blue.800}',
            900: '{blue.900}',
            950: '{blue.950}'
        },
        formField: {
            paddingY: '0.75rem',
            borderRadius: '{border.radius.lg}'
        },
        colorScheme: {
            light: {
                primary: {
                    color: 'var(--primary-color)',
                    contrastColor: 'var(--guardian-on-primary-color)',
                    hoverColor: 'var(--button-primary-color-hover)',
                    activeColor: 'var(--button-primary-color-hover)'
                },
                content: {
                    background: 'var(--guardian-background)',
                    hoverBackground: 'var(--guardian-hover)',
                    borderColor: 'var(--guardian-border-color)',
                    color: 'var(--guardian-font-color)',
                    hoverColor: 'var(--guardian-font-color)'
                },
                formField: {
                    background: 'var(--guardian-background)',
                    borderColor: 'var(--guardian-border-color)',
                    hoverBorderColor: 'var(--primary-color)',
                    color: 'var(--guardian-font-color)',
                    placeholderColor: 'var(--guardian-grid-color)',
                    iconColor: 'var(--guardian-grid-color)',
                    shadow: 'none'
                },
                text: {
                    color: 'var(--guardian-font-color)',
                    mutedColor: 'var(--guardian-grid-color)'
                },
                overlay: {
                    select: {
                        background: 'var(--guardian-background)',
                        borderColor: 'var(--guardian-border-color)',
                        color: 'var(--guardian-font-color)'
                    },
                    popover: {
                        background: 'var(--guardian-background)',
                        borderColor: 'var(--guardian-border-color)',
                        color: 'var(--guardian-font-color)'
                    },
                    modal: {
                        background: 'var(--guardian-background)',
                        borderColor: 'var(--guardian-border-color)',
                        color: 'var(--guardian-font-color)'
                    }
                },
                list: {
                    option: {
                        color: 'var(--guardian-font-color)',
                        focusBackground: 'var(--guardian-hover)',
                        focusColor: 'var(--guardian-font-color)'
                    }
                }
            }
        }
    },
    components: {
        button: {
            root: {
                borderRadius: '{border.radius.md}'
            },
            colorScheme: {
                light: {
                    outlined: {
                        primary: {
                            borderColor: '{primary.color}'
                        }
                    }
                }
            }
        },
        selectbutton: {
            root: {
                borderRadius: '{border.radius.md}'
            }
        }
    }
});
