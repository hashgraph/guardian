import { BlockValidator, IBlockProp } from '../../block-validators/index.js';
import { CommonBlock } from './common.js';
import { validatePresetConditions, validateReadonlyPresets } from '../../helpers/preset-check.js';

/**
 * Request VC document block
 */
export class RequestVcDocumentBlock {
    /**
     * Block type
     */
    public static readonly blockType: string = 'requestVcDocumentBlock';

    /**
     * Validate block options
     * @param validator
     * @param config
     */
    public static async validate(validator: BlockValidator, ref: IBlockProp): Promise<void> {
        try {
            await CommonBlock.validate(validator, ref);
            validator.checkBlockError(
                validator.validateSchemaVariable('schema', ref.options.schema, true)
            );
            validator.checkBlockError(
                validator.validateSchemaVariable('presetSchema', ref.options.presetSchema, false)
            );
            validateReadonlyPresets(validator, ref.options);
            validatePresetConditions(validator, ref.options);
        } catch (error) {
            validator.addError(`Unhandled exception ${validator.getErrorMessage(error)}`);
        }
    }
}
