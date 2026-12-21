import { BlockValidator, IBlockProp } from '../../block-validators/index.js';
import { CommonBlock } from './common.js';

/**
 * External table block. The data source, its columns and the bindings are checked with the other data
 * source references of the policy (`validateExternalData`).
 */
export class ExternalTableBlock {
    /**
     * Block type
     */
    public static readonly blockType: string = 'externalTableBlock';

    /**
     * Validate block options
     * @param validator
     * @param ref
     */
    public static async validate(validator: BlockValidator, ref: IBlockProp): Promise<void> {
        try {
            await CommonBlock.validate(validator, ref);
            if (!ref.options.dataSource) {
                validator.addError('Data source is not selected');
            }
        } catch (error) {
            validator.addError(`Unhandled exception ${validator.getErrorMessage(error)}`);
        }
    }
}
